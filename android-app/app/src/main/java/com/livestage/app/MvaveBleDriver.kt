package com.livestage.app

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Native Android Bluetooth LE driver for M-VAVE pedals:
 *  - M-VAVE / Jieli Serial GATT (AE40 / AE41 TX / AE42 RX): Blackbox, Tank-G, Tank-B, Tank-Mini, MK-20, MK-300, Pocket Amp, KPTPro
 *  - Standard BLE-MIDI (03B80E5A / 7772E5DB): M-VAVE Chocolate, Chocolate Plus, wireless foot controllers
 */
@SuppressLint("MissingPermission")
class MvaveBleDriver(
    private val context: Context,
    private val onState: (state: String, detail: String, mode: String, devName: String) -> Unit,
    private val onDataHex: (hex: String) -> Unit,
    private val onMidiMsg: (status: Int, d1: Int, d2: Int) -> Unit,
    private val onDeviceFound: (devJson: String) -> Unit
) {
    companion object {
        val UUID_MVAVE_SVC: UUID = UUID.fromString("0000ae40-0000-1000-8000-00805f9b34fb")
        val UUID_MVAVE_TX: UUID  = UUID.fromString("0000ae41-0000-1000-8000-00805f9b34fb")
        val UUID_MVAVE_RX: UUID  = UUID.fromString("0000ae42-0000-1000-8000-00805f9b34fb")
        val UUID_MIDI_SVC: UUID  = UUID.fromString("03b80e5a-ede8-4b33-a751-6ce34ec4c700")
        val UUID_MIDI_CHAR: UUID = UUID.fromString("7772e5db-3868-4112-a1a9-f2669d106bf3")
        val UUID_CCCD: UUID      = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

        fun requiredPermissions(): Array<String> {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                arrayOf(
                    Manifest.permission.BLUETOOTH_SCAN,
                    Manifest.permission.BLUETOOTH_CONNECT
                )
            } else {
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
            }
        }

        fun detectModel(rawName: String?): String {
            val n = (rawName ?: "").lowercase()
            return when {
                n.contains("kpt") -> "kptpro"
                n.contains("mk-300") || n.contains("mk300") || n.contains("urm1000") -> "mk300"
                n.contains("mk-20") || n.contains("mk20") || n.contains("urm500") || n.contains("moyubox_plus") || n.contains("moyuboxplus") -> "mk20"
                n.contains("tank-b") || n.contains("tankb") || n.contains("tank_b") -> "tankb"
                n.contains("tank-g") || n.contains("tankg") || n.contains("tank_g") -> "tankg"
                n.contains("tank-mini") || n.contains("tankmini") || n.contains("tank_mini") -> "blackbox"
                n.contains("tank") -> "tankg"
                n.contains("hush") || n.contains("microbox") -> "hush"
                n.contains("cube") -> "cubebaby"
                n.contains("blackbox") || n.contains("black_box") || n.contains("pocket") || n.contains("moyubox") || n.contains("ampsim") || n.contains("baio") || n.contains("ke1") || n.contains("sk17") -> "blackbox"
                n.contains("chocolate") || n.contains("footctrl") || n.contains("midi") || n.contains("sinco") || n.contains("sk-1") -> "chocolate"
                else -> "unknown"
            }
        }

        fun isLikelyMvave(rawName: String?, hasAe40: Boolean, hasMidi: Boolean): Boolean {
            if (hasAe40 || hasMidi) return true
            val n = (rawName ?: "").lowercase()
            val hints = listOf("tank", "blackbox", "black_box", "m-vave", "mvave", "chocolate", "footctrl", "cuvave", "sinco", "jieli", "cube", "mk-300", "mk300", "mk-20", "mk20", "pocket", "kpt", "moyubox", "ampsim", "baio", "hush", "urm500", "midi")
            return hints.any { n.contains(it) }
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private val writePool = Executors.newSingleThreadExecutor()

    private var scanner: BluetoothLeScanner? = null
    private var scanCb: ScanCallback? = null
    private var stopScanRunnable: Runnable? = null
    @Volatile private var scanning = false

    @Volatile private var gatt: BluetoothGatt? = null
    @Volatile private var txChar: BluetoothGattCharacteristic? = null
    @Volatile private var activeMode: String = "none" // "ae40" | "midi" | "none"
    @Volatile private var activeName: String = ""
    @Volatile private var lastAddress: String = ""
    @Volatile private var lastName: String = ""
    @Volatile private var userDisconnected: Boolean = false
    @Volatile private var reconnectAttempts: Int = 0
    private var reconnectRunnable: Runnable? = null
    @Volatile private var mtu: Int = 23
    @Volatile private var ready: Boolean = false

    private fun adapter(): BluetoothAdapter? {
        val mgr = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return mgr?.adapter
    }

    fun missingPermissions(): List<String> {
        return requiredPermissions().filter {
            context.checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
        }
    }

    fun hasPermissions(): Boolean = missingPermissions().isEmpty()

    fun isBluetoothEnabled(): Boolean = adapter()?.isEnabled == true

    fun bondedDevicesJson(): String {
        val out = JSONArray()
        if (!hasPermissions()) return out.toString()
        val ad = adapter() ?: return out.toString()
        if (!ad.isEnabled) return out.toString()
        try {
            for (d in ad.bondedDevices) {
                val name = d.name ?: continue
                if (d.type == BluetoothDevice.DEVICE_TYPE_CLASSIC) continue
                val model = detectModel(name)
                val likely = isLikelyMvave(name, false, false)
                out.put(JSONObject().apply {
                    put("name", name)
                    put("address", d.address)
                    put("rssi", -50)
                    put("bonded", true)
                    put("detectedModel", model)
                    put("isMvave", likely)
                    put("hasAe40", model in listOf("kptpro", "mk300", "mk20", "tankg", "tankb", "blackbox", "cubebaby", "hush"))
                    put("hasMidi", model == "chocolate")
                })
            }
        } catch (_: Exception) {}
        return out.toString()
    }

    fun startScan(durationMs: Long = 12000L): String {
        if (!hasPermissions()) return "NEED_PERMISSION"
        val ad = adapter() ?: return "NO_BLUETOOTH"
        if (!ad.isEnabled) return "BT_OFF"

        stopScan()

        // First emit bonded LE devices (Tank-G v2 often stays bonded without advertising when audio is paired)
        try {
            for (d in ad.bondedDevices) {
                val name = d.name ?: continue
                if (d.type == BluetoothDevice.DEVICE_TYPE_CLASSIC) continue
                val model = detectModel(name)
                val likely = isLikelyMvave(name, false, false)
                if (likely) {
                    val obj = JSONObject().apply {
                        put("name", name)
                        put("address", d.address)
                        put("rssi", -48)
                        put("bonded", true)
                        put("detectedModel", model)
                        put("isMvave", true)
                        put("hasAe40", model in listOf("kptpro", "mk300", "mk20", "tankg", "tankb", "blackbox", "cubebaby", "hush"))
                        put("hasMidi", model == "chocolate")
                    }
                    onDeviceFound(obj.toString())
                }
            }
        } catch (_: Exception) {}

        val sc = ad.bluetoothLeScanner ?: return "NO_SCANNER"
        scanner = sc
        val cb = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult?) {
                val r = result ?: return
                val dev = r.device ?: return
                val rec = r.scanRecord
                val name = (rec?.deviceName ?: dev.name ?: "").trim()
                val uuids = rec?.serviceUuids?.map { it.uuid } ?: emptyList()
                val hasAe40 = uuids.any { it == UUID_MVAVE_SVC }
                val hasMidi = uuids.any { it == UUID_MIDI_SVC }
                val likely = isLikelyMvave(name, hasAe40, hasMidi)
                if (name.isEmpty() && !hasAe40 && !hasMidi) return
                val displayName = if (name.isNotEmpty()) name else if (hasAe40) "M-VAVE Pedal BLE" else "BLE-MIDI Controller"
                val model = when {
                    detectModel(displayName) != "unknown" -> detectModel(displayName)
                    hasMidi && !hasAe40 -> "chocolate"
                    hasAe40 -> "blackbox"
                    else -> "unknown"
                }
                val obj = JSONObject().apply {
                    put("name", displayName)
                    put("address", dev.address)
                    put("rssi", r.rssi)
                    put("bonded", dev.bondState == BluetoothDevice.BOND_BONDED)
                    put("detectedModel", model)
                    put("isMvave", likely)
                    put("hasAe40", hasAe40)
                    put("hasMidi", hasMidi)
                }
                onDeviceFound(obj.toString())
            }

            override fun onScanFailed(errorCode: Int) {
                scanning = false
                onState("scan_error", "Error escaneo BLE ($errorCode)", activeMode, activeName)
            }
        }
        scanCb = cb
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build()
        try {
            scanning = true
            sc.startScan(null, settings, cb)
            onState("scanning", "Buscando pedales M-VAVE...", activeMode, activeName)
            val stopRun = Runnable { stopScan() }
            stopScanRunnable = stopRun
            handler.postDelayed(stopRun, durationMs)
            return "OK"
        } catch (e: Exception) {
            scanning = false
            return "ERR:" + (e.message ?: "scan")
        }
    }

    fun stopScan() {
        stopScanRunnable?.let { handler.removeCallbacks(it) }
        stopScanRunnable = null
        if (scanning) {
            scanning = false
            try { scanCb?.let { scanner?.stopScan(it) } } catch (_: Exception) {}
            onState("scan_stopped", "", activeMode, activeName)
        }
        scanCb = null
    }

    private fun cancelReconnect() {
        reconnectRunnable?.let { handler.removeCallbacks(it) }
        reconnectRunnable = null
    }

    fun connect(address: String, preferredName: String = "") {
        if (!hasPermissions()) {
            onState("error", "Faltan permisos de Bluetooth", "none", "")
            return
        }
        val ad = adapter()
        if (ad == null || !ad.isEnabled) {
            onState("error", "Activá el Bluetooth del teléfono", "none", "")
            return
        }
        stopScan()
        cancelReconnect()
        userDisconnected = false
        reconnectAttempts = 0
        val hadLink = gatt != null
        disconnectSilent()
        activeName = preferredName.ifBlank { address }
        lastAddress = address
        lastName = activeName
        onState("connecting", "Conectando con $activeName...", "none", activeName)

        // Android keeps a dying LE link ~1s after close(); short delay avoids ghost subscriptions
        val delay = if (hadLink) 1200L else 60L
        handler.postDelayed({ connectInternal(ad, address, preferredName) }, delay)
    }

    private fun scheduleAutoReconnect() {
        if (userDisconnected || lastAddress.isEmpty()) return
        val ad = adapter() ?: return
        if (!ad.isEnabled) return
        if (reconnectAttempts >= 5) {
            onState("disconnected", "Se perdió la conexión con $activeName", "none", activeName)
            return
        }
        reconnectAttempts++
        val delays = longArrayOf(900L, 1800L, 3000L, 4500L, 6000L)
        val waitMs = delays[minOf(reconnectAttempts - 1, delays.size - 1)]
        onState("reconnecting", "Reconectando con $activeName ($reconnectAttempts/5)...", "none", activeName)
        cancelReconnect()
        val r = Runnable {
            if (!userDisconnected && gatt == null) {
                connectInternal(ad, lastAddress, lastName)
            }
        }
        reconnectRunnable = r
        handler.postDelayed(r, waitMs)
    }

    private fun markReady(g: BluetoothGatt) {
        if (g !== gatt || ready) return
        ready = true
        reconnectAttempts = 0
        try { g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH) } catch (_: Exception) {}
        onState("ready", "MTU $mtu", activeMode, activeName)
    }

    private fun connectInternal(ad: BluetoothAdapter, address: String, preferredName: String) {
        val dev = try {
            ad.getRemoteDevice(address)
        } catch (e: Exception) {
            onState("error", "Dirección BLE inválida", "none", "")
            return
        }
        activeName = preferredName.ifBlank { dev.name ?: address }

        val cb = object : BluetoothGattCallback() {
            private var mtuAsked = false
            private var discovering = false
            private var subscribed = false

            override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                if (g !== gatt) {
                    if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        try { g.close() } catch (_: Exception) {}
                    }
                    return
                }
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    try { g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH) } catch (_: Exception) {}
                    if (!mtuAsked) {
                        mtuAsked = true
                        val ok = try { g.requestMtu(247) } catch (_: Exception) { false }
                        if (!ok) {
                            discovering = true
                            g.discoverServices()
                        } else {
                            // Fallback if peripheral ignores MTU request
                            handler.postDelayed({
                                if (g === gatt && !discovering) {
                                    discovering = true
                                    try { g.discoverServices() } catch (_: Exception) {}
                                }
                            }, 1600L)
                        }
                    }
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    val wasReady = ready
                    ready = false
                    txChar = null
                    activeMode = "none"
                    try { g.close() } catch (_: Exception) {}
                    if (g === gatt) gatt = null
                    if (!userDisconnected && lastAddress.isNotEmpty() && (wasReady || reconnectAttempts > 0)) {
                        scheduleAutoReconnect()
                    } else {
                        onState(if (wasReady) "disconnected" else "error", "Desconectado (código $status)", "none", activeName)
                    }
                }
            }

            override fun onMtuChanged(g: BluetoothGatt, newMtu: Int, status: Int) {
                if (g !== gatt) return
                if (newMtu >= 23) mtu = newMtu
                if (!discovering) {
                    discovering = true
                    try { g.discoverServices() } catch (_: Exception) {}
                }
            }

            override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
                if (g !== gatt || subscribed) return
                subscribed = true

                // Priority 1: M-VAVE Jieli Serial Editor Service (AE40 / AE41 / AE42)
                val mvSvc = g.getService(UUID_MVAVE_SVC)
                val mvTx = mvSvc?.getCharacteristic(UUID_MVAVE_TX)
                val mvRx = mvSvc?.getCharacteristic(UUID_MVAVE_RX)
                if (mvSvc != null && mvTx != null && mvRx != null) {
                    txChar = mvTx
                    activeMode = "ae40"
                    enableNotify(g, mvRx)
                    return
                }

                // Priority 2: Standard BLE-MIDI Service (M-VAVE Chocolate / Plus / Foot Controllers)
                val midiSvc = g.getService(UUID_MIDI_SVC)
                val midiCh = midiSvc?.getCharacteristic(UUID_MIDI_CHAR)
                if (midiSvc != null && midiCh != null) {
                    txChar = midiCh
                    activeMode = "midi"
                    enableNotify(g, midiCh)
                    return
                }

                onState("error", "Este dispositivo no tiene servicio M-VAVE (AE40) ni BLE-MIDI", "none", activeName)
                disconnectSilent()
            }

            private fun enableNotify(g: BluetoothGatt, rx: BluetoothGattCharacteristic) {
                g.setCharacteristicNotification(rx, true)
                val desc = rx.getDescriptor(UUID_CCCD)
                if (desc == null) {
                    markReady(g)
                    return
                }
                writeCccd(g, desc, 0)
            }

            private fun writeCccd(g: BluetoothGatt, desc: BluetoothGattDescriptor, attempt: Int) {
                if (g !== gatt) return
                val ok = try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        g.writeDescriptor(desc, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothGatt.GATT_SUCCESS
                    } else {
                        @Suppress("DEPRECATION")
                        desc.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        @Suppress("DEPRECATION")
                        g.writeDescriptor(desc)
                    }
                } catch (_: Exception) {
                    false
                }
                if (ok) {
                    // Bonded M-VAVE pedals sometimes omit descriptor write callback even though notifications work
                    handler.postDelayed({
                        if (g === gatt && !ready) {
                            markReady(g)
                        }
                    }, 1500L)
                    return
                }
                if (attempt < 10) {
                    handler.postDelayed({ writeCccd(g, desc, attempt + 1) }, 160L)
                } else {
                    onState("error", "No se pudieron activar las notificaciones BLE", "none", activeName)
                }
            }

            override fun onDescriptorWrite(g: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
                if (g !== gatt) return
                if (!ready) {
                    if (status == BluetoothGatt.GATT_SUCCESS) {
                        markReady(g)
                    } else {
                        onState("error", "CCCD status $status", activeMode, activeName)
                    }
                }
            }

            @Deprecated("Deprecated in API 33")
            override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
                if (g !== gatt) return
                @Suppress("DEPRECATION")
                val bytes = characteristic.value ?: return
                handleIncoming(characteristic.uuid, bytes)
            }

            override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
                if (g !== gatt) return
                handleIncoming(characteristic.uuid, value)
            }
        }

        gatt = try {
            dev.connectGatt(context, false, cb, BluetoothDevice.TRANSPORT_LE)
        } catch (e: Exception) {
            onState("error", e.message ?: "Error iniciando conexión BLE", "none", activeName)
            null
        }
    }

    private fun handleIncoming(uuid: UUID, bytes: ByteArray) {
        if (bytes.isEmpty()) return
        if (uuid == UUID_MIDI_CHAR) {
            parseBleMidiPacket(bytes)
        } else {
            onDataHex(bytesToHex(bytes))
        }
    }

    /** Parse standard BLE-MIDI notification packets into 3-byte MIDI messages (PC/CC/Note). */
    private fun parseBleMidiPacket(pkt: ByteArray) {
        if (pkt.size < 3) return
        var i = 1 // skip BLE-MIDI header byte (10xxxxxx)
        var runningStatus = 0
        while (i < pkt.size) {
            var b = pkt[i].toInt() and 0xFF
            // Timestamp byte (bit 7 = 1) followed by status or data
            if ((b and 0x80) != 0) {
                if (i + 1 < pkt.size) {
                    val next = pkt[i + 1].toInt() and 0xFF
                    if ((next and 0x80) != 0 && next < 0xF0) {
                        runningStatus = next
                        i += 2
                    } else if ((next and 0x80) == 0 && runningStatus != 0) {
                        i += 1
                    } else {
                        i += 1
                        continue
                    }
                } else break
            }
            if (runningStatus == 0 || i >= pkt.size) { i++; continue }
            val type = runningStatus and 0xF0
            if (type == 0xC0 || type == 0xD0) {
                val d1 = pkt[i].toInt() and 0x7F
                onMidiMsg(runningStatus, d1, 0)
                i += 1
            } else if (type == 0x80 || type == 0x90 || type == 0xA0 || type == 0xB0 || type == 0xE0) {
                if (i + 1 < pkt.size) {
                    val d1 = pkt[i].toInt() and 0x7F
                    val d2 = pkt[i + 1].toInt() and 0x7F
                    onMidiMsg(runningStatus, d1, d2)
                    i += 2
                } else break
            } else {
                i += 1
            }
        }
    }

    fun writeHex(hexStr: String): Boolean {
        val data = hexToBytes(hexStr) ?: return false
        if (!ready || gatt == null || txChar == null) return false
        writePool.execute { writeBytesBlocking(data) }
        return true
    }

    fun sendBleMidi(status: Int, d1: Int, d2: Int): Boolean {
        if (!ready || activeMode != "midi" || gatt == null || txChar == null) return false
        val type = status and 0xF0
        val pkt = if (type == 0xC0 || type == 0xD0) {
            byteArrayOf(0x80.toByte(), 0x80.toByte(), (status and 0xFF).toByte(), (d1 and 0x7F).toByte())
        } else {
            byteArrayOf(0x80.toByte(), 0x80.toByte(), (status and 0xFF).toByte(), (d1 and 0x7F).toByte(), (d2 and 0x7F).toByte())
        }
        writePool.execute { writeBytesBlocking(pkt) }
        return true
    }

    private fun writeBytesBlocking(data: ByteArray): Boolean {
        val g = gatt ?: return false
        val tx = txChar ?: return false
        if (!ready) return false
        val chunkSize = maxOf(20, minOf(180, mtu - 3))
        val useNoResp = (tx.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
        val writeType = if (useNoResp) BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE else BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        var offset = 0
        while (offset < data.size) {
            val end = minOf(data.size, offset + chunkSize)
            val slice = data.copyOfRange(offset, end)
            var sent = false
            for (tries in 0 until 40) {
                sent = try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        g.writeCharacteristic(tx, slice, writeType) == BluetoothGatt.GATT_SUCCESS
                    } else {
                        @Suppress("DEPRECATION")
                        tx.writeType = writeType
                        @Suppress("DEPRECATION")
                        tx.value = slice
                        @Suppress("DEPRECATION")
                        g.writeCharacteristic(tx)
                    }
                } catch (_: Exception) {
                    false
                }
                if (sent) break
                try { Thread.sleep(12) } catch (_: InterruptedException) { return false }
            }
            if (!sent) return false
            if (end < data.size) {
                try { Thread.sleep(18) } catch (_: InterruptedException) {}
            }
            offset = end
        }
        try { Thread.sleep(12) } catch (_: InterruptedException) {}
        return true
    }

    private fun disconnectSilent() {
        ready = false
        txChar = null
        activeMode = "none"
        val g = gatt
        gatt = null
        if (g != null) {
            try { g.disconnect() } catch (_: Exception) {}
            try { g.close() } catch (_: Exception) {}
        }
    }

    fun disconnect() {
        userDisconnected = true
        cancelReconnect()
        stopScan()
        val was = gatt != null || lastAddress.isNotEmpty()
        lastAddress = ""
        val prevName = activeName
        disconnectSilent()
        if (was) onState("disconnected", "Desconectado", "none", prevName)
    }

    fun release() {
        userDisconnected = true
        cancelReconnect()
        disconnectSilent()
        stopScan()
        try { writePool.shutdownNow() } catch (_: Exception) {}
    }

    private fun bytesToHex(b: ByteArray): String {
        val sb = StringBuilder(b.size * 2)
        for (x in b) sb.append(String.format("%02x", x.toInt() and 0xFF))
        return sb.toString()
    }

    private fun hexToBytes(raw: String): ByteArray? {
        val clean = raw.replace(Regex("[^0-9a-fA-F]"), "")
        if (clean.isEmpty() || clean.length % 2 != 0) return null
        val out = ByteArray(clean.length / 2)
        for (i in out.indices) {
            out[i] = clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
        }
        return out
    }
}
