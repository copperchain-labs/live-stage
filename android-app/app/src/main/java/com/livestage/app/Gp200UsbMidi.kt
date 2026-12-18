package com.livestage.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiInputPort
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.CRC32

/**
 * Dual-Engine Direct USB-OTG MIDI driver for Valeton GP-200 on Android (no PC required!).
 *
 * Engine 1 (Primary — exact proven v1.7.0 path): Android MidiManager with full-frame SysEx send
 *   and zero-popup kernel snd-usb-audio driver.
 *
 * Engine 2 (Fallback): Direct Android UsbManager USB-MIDI 1.0 Bulk/Int transport (4-byte Event Packets,
 *   64-byte packet reader) for phones whose MidiManager doesn't enumerate composite USB Audio+MIDI devices.
 */
class Gp200UsbMidi(private val context: Context) {

    companion object {
        private val MAGIC = byteArrayOf(0x21, 0x25, 0x7E, 0x47, 0x50, 0x2D, 0x32)
        private const val VALETON_VID = 0x84EF
        private const val GP200_PID_NORMAL = 0x002A
        private const val GP200_PID_BOOT = 0x002B
        private const val USB_ID_OFFSET = 100_000
        private const val ACTION_USB_PERM = "com.gp200.modstudio.USB_PERMISSION"
    }

    private val usbManager: UsbManager? = context.getSystemService(Context.USB_SERVICE) as? UsbManager
    private val midiManager: MidiManager? = context.getSystemService(Context.MIDI_SERVICE) as? MidiManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioLock = java.util.concurrent.locks.ReentrantLock(true)
    private val txLock = Any()
    private val interactivePending = AtomicInteger(0)
    private val latestPresetSelectSeq = AtomicInteger(0)
    private var lastPollSig: String = ""

    // Engine 1: Android MidiManager state (proven v1.7.0 path)
    @Volatile private var midiDevice: MidiDevice? = null
    @Volatile private var inPort: MidiInputPort? = null
    @Volatile private var outPort: MidiOutputPort? = null

    // Engine 2: Direct UsbManager Bulk fallback state
    @Volatile private var usbConn: UsbDeviceConnection? = null
    @Volatile private var usbIntf: UsbInterface? = null
    @Volatile private var usbEpOut: UsbEndpoint? = null
    @Volatile private var usbEpIn: UsbEndpoint? = null
    private val usbRxRunning = AtomicBoolean(false)
    @Volatile private var usbRxThread: Thread? = null

    @Volatile var connectedName: String = ""
        private set
    @Volatile var connectedEngine: String = ""
        private set
    @Volatile var onConnectionLost: ((String) -> Unit)? = null
    @Volatile private var usbConnectedDeviceId: Int = -1
    @Volatile private var lastIntentUsbDevice: UsbDevice? = null

    fun onSystemUsbAttached(dev: UsbDevice?) {
        if (dev != null) lastIntentUsbDevice = dev
    }

    fun findValetonUsbDevice(): UsbDevice? {
        val list = usbManager?.deviceList?.values ?: return lastIntentUsbDevice
        return list.firstOrNull { it.vendorId == VALETON_VID && it.productId != GP200_PID_BOOT }
            ?: list.firstOrNull { findUsbMidiEndpoints(it) != null }
            ?: list.firstOrNull { it.vendorId == VALETON_VID }
    }

    fun usbPermissionStatus(): JSONObject {
        val dev = findValetonUsbDevice()
        val isBoot = dev != null && dev.vendorId == VALETON_VID && dev.productId == GP200_PID_BOOT
        val hasPerm = dev != null && (usbManager?.hasPermission(dev) == true)
        return JSONObject().apply {
            put("devicePresent", dev != null)
            put("hasPermission", hasPerm)
            put("isBootloader", isBoot)
            put("deviceName", dev?.productName?.trim()?.ifEmpty { "Valeton GP-200" } ?: "")
            put("vidPid", if (dev != null) "%04X:%04X".format(dev.vendorId, dev.productId) else "")
        }
    }

    fun requestDefaultPermissionSync(): Pair<Boolean, String> {
        val mgr = usbManager ?: return false to "Este teléfono no expone USB Host OTG."
        val dev = findValetonUsbDevice()
            ?: return false to "Enchufá la Valeton GP-200 por USB-C OTG primero para fijar Live Studio como predeterminada."
        if (dev.vendorId == VALETON_VID && dev.productId == GP200_PID_BOOT) {
            return false to "La GP-200 está en Modo Bootloader. Reiniciala normalmente."
        }
        if (mgr.hasPermission(dev)) {
            return true to "Permiso USB ya concedido para ${(dev.productName ?: "Valeton GP-200").trim()}. Si querés restablecer el diálogo 'Abrir siempre', usá Ajustes de Android."
        }
        val ok = requestUsbPermissionSync(mgr, dev)
        return if (ok) {
            true to "✓ Permiso USB concedido. Live Studio abrirá y conectará automáticamente con la GP-200."
        } else {
            false to "Permiso USB no concedido. Reintentá y marcá 'Usar de forma predeterminada'."
        }
    }

    // Live TX/RX diagnostics counters for instant troubleshooting
    private val txFrameCount = AtomicInteger(0)
    private val rxByteCount = AtomicInteger(0)
    private val rxSysexCount = AtomicInteger(0)
    private val rxValidFrameCount = AtomicInteger(0)
    @Volatile private var lastTraceNote: String = "sin intentos aún"

    private data class CompletedSysex(val cmd: Int, val payload: ByteArray, val wasPartial: Boolean)

    // SysEx RX stream & chunk reassembler (thread-safe FIFO queue!)
    private val sysexLock = Any()
    private val rxLock = Object()
    private var inSysex = false
    private val sysexBuf = ByteArrayOutputStream(2048)
    private var asmCmd = -1
    private var asmTotal = 0
    private var asmBuf: ByteArray? = null
    private var asmReceived = 0
    private val rxQueue = ArrayDeque<CompletedSysex>(32)
    private var initialPresetRaw: ByteArray? = null

    // Cached active preset mirror for fast writes
    private var activeSlot = 0
    private var activeTempo = 120
    private var activeVol = 50
    private var activeName = "GP-200 USB"
    private var activeChainRaw = ByteArray(16).apply {
        this[2] = 5; this[3] = 7
        for (i in 0 until 11) this[4 + i] = i.toByte()
    }
    private val activeCodes = IntArray(11)
    private val activeEnabled = BooleanArray(11)
    private val activeParams = Array(11) { FloatArray(15) }

    // Firmware & Mod runtime state (Stock / Goaltoday MX42-43 / GP Forge GPF1 / GP-Snap 0x200C)
    private var usbIdentityHex = ""
    private var usbFormatCode = 0
    private var usbCapabilities = 0
    private var usbMaxChunk = 160
    private var usbMxeInfo: JSONObject? = null
    private var usbGpForgeActive = false
    private var usbGpForgeVer = 0
    private var usbGpForgeDspPermille = -1
    private var usbGpSnapInfo: JSONObject? = null
    private var usbGpSnapTapTempo = "preset"
    private val usbGpSnapGuestsByBlock = LinkedHashMap<Int, List<Int>>()
    private var usbGpSnapSceneMode = false
    private var usbGpSnapActiveScene: Int? = null
    private val usbGpSnapSceneNames = arrayOfNulls<String>(4)
    private var usbGpSnapSavedMask = 0
    private var usbGpSnapCachedSlot = -1
    private var usbDualChain: JSONObject? = null
    private var usbSceneStatus: Int? = null
    private var lastSceneCmdAtMs: Long = 0L

    private var usbCabMap: IntArray? = null
    private val usbUserIrs = Array(20) { i -> Triple(i, 1, "") }
    private val usbNamSlots = Array(32) { i -> Pair(false, "") }
    private var mxeNonceSeq = 1001
    private var gpSnapSeq = 1

    val isConnected: Boolean
        get() = (inPort != null && outPort != null) || (usbConn != null && usbEpOut != null && usbEpIn != null)

    fun hasGp200Connected(): Boolean {
        val mDevs = listMidiManagerDevices()
        if (mDevs.any { isGp200MidiInfo(it) }) return true
        val uDevs = usbManager?.deviceList?.values ?: return false
        return uDevs.any {
            (it.vendorId == VALETON_VID && it.productId != GP200_PID_BOOT) ||
                findUsbMidiEndpoints(it) != null
        }
    }

    private fun isGp200MidiInfo(info: MidiDeviceInfo): Boolean {
        val n = (info.properties.getString(MidiDeviceInfo.PROPERTY_NAME) ?: "") + " " +
            (info.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT) ?: "") + " " +
            (info.properties.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER) ?: "")
        return n.contains("GP-200", true) || n.contains("GP200", true) || n.contains("VALETON", true)
    }

    private fun crc32Bytes(data: ByteArray, offset: Int = 0, len: Int = data.size - offset): Int {
        val c = CRC32()
        c.update(data, offset, len)
        return (c.value and 0xFFFFFFFFL).toInt()
    }

    private fun capNamesList(mask: Int): List<String> {
        val defs = listOf(
            1 to "CoherentActive", 2 to "UniversalSlotSix", 4 to "SlotElevenParameter12",
            8 to "Chain", 16 to "SceneSnapshot", 32 to "SceneRestore", 64 to "SceneBase",
            128 to "NamNames", 256 to "PresetAdmission", 512 to "NamUpload", 1024 to "NamRecovery",
            2048 to "CabMap", 4096 to "BranchPan", 8192 to "DrumLive", 16384 to "DrumBank", 32768 to "DrumLength"
        )
        val out = mutableListOf<String>()
        for ((bit, nm) in defs) if ((mask and bit) != 0) out.add(nm)
        if (usbGpSnapInfo != null) out.add("GpSnapScenes")
        return out
    }

    private fun inferGoaltodayVersion(mask: Int): String = when {
        (mask and 8192) != 0 -> "0.8.1+"
        (mask and 4096) != 0 -> "0.8.0"
        (mask and 512) != 0 -> "0.7.x"
        else -> "MX42"
    }

    private fun fwProfileName(): String = when {
        usbGpForgeActive -> "gpforge"
        usbCapabilities != 0 -> "goaltoday"
        usbGpSnapInfo != null -> "gpsnap"
        else -> "stock"
    }

    private fun fwModVersion(): String = when {
        usbGpForgeActive -> {
            if (usbGpForgeVer >= 2000) "v${usbGpForgeVer - 2000}"
            else if (usbGpForgeVer >= 100) {
                val p = usbGpForgeVer % 100
                if (p > 0) "g0.${usbGpForgeVer / 100}.$p" else "g0.${usbGpForgeVer / 100}"
            } else if (usbGpForgeVer > 0) "v$usbGpForgeVer" else "v12"
        }
        usbCapabilities != 0 -> inferGoaltodayVersion(usbCapabilities)
        usbGpSnapInfo != null -> usbGpSnapInfo?.optString("version", "1.0.0") ?: "1.0.0"
        usbFormatCode >= 0x0200 -> "V1.8.x"
        else -> ""
    }

    private fun fwModeLabel(): String = when {
        usbGpForgeActive -> "GP Forge (${fwModVersion()} · 80 modelos)"
        usbCapabilities != 0 -> {
            val gv = inferGoaltodayVersion(usbCapabilities)
            if (gv != "MX42") "Mod Goaltoday v$gv (MX42)" else "Mod Goaltoday (MX42)"
        }
        usbGpSnapInfo != null -> "GP-Snap v${usbGpSnapInfo?.optString("version", "1.0.0") ?: "1.0.0"} (Groove Gurus)"
        usbFormatCode >= 0x0200 -> "Valeton GP-200 Stock (V1.8.x)"
        else -> "Valeton GP-200 Stock"
    }

    private fun findUsbMidiEndpoints(dev: UsbDevice): Triple<UsbInterface, UsbEndpoint, UsbEndpoint>? {
        // 1. Standard USB Audio Class (1) + MIDI Streaming Subclass (3), preferring altSetting 0 (MIDI 1.0!)
        for (preferAlt0 in listOf(true, false)) {
            for (i in 0 until dev.interfaceCount) {
                val intf = dev.getInterface(i)
                if (preferAlt0 && intf.alternateSetting != 0) continue
                if (intf.interfaceClass == UsbConstants.USB_CLASS_AUDIO && intf.interfaceSubclass == 3) {
                    val pair = extractBulkPair(intf)
                    if (pair != null) return Triple(intf, pair.first, pair.second)
                }
            }
        }
        // 2. Fallback for any Valeton GP-200 / X / R / LT / JR (non-bootloader): any interface with Bulk/Int OUT + IN pair
        if (dev.vendorId == VALETON_VID && dev.productId != GP200_PID_BOOT) {
            for (i in 0 until dev.interfaceCount) {
                val intf = dev.getInterface(i)
                val pair = extractBulkPair(intf)
                if (pair != null) return Triple(intf, pair.first, pair.second)
            }
        }
        return null
    }

    private fun extractBulkPair(intf: UsbInterface): Pair<UsbEndpoint, UsbEndpoint>? {
        for (pass in 0..1) {
            var outEp: UsbEndpoint? = null
            var inEp: UsbEndpoint? = null
            val wantedType = if (pass == 0) UsbConstants.USB_ENDPOINT_XFER_BULK else UsbConstants.USB_ENDPOINT_XFER_INT
            for (e in 0 until intf.endpointCount) {
                val ep = intf.getEndpoint(e)
                if (ep.type == wantedType) {
                    if (ep.direction == UsbConstants.USB_DIR_OUT && outEp == null) outEp = ep
                    if (ep.direction == UsbConstants.USB_DIR_IN && inEp == null) inEp = ep
                }
            }
            if (outEp != null && inEp != null) return outEp to inEp
        }
        return null
    }

    private fun listMidiManagerDevices(): List<MidiDeviceInfo> {
        val mgr = midiManager ?: return emptyList()
        val seen = LinkedHashMap<Int, MidiDeviceInfo>()
        // Legacy mgr.devices first (exact v1.7.0 order), then API 33+ BYTE_STREAM
        @Suppress("DEPRECATION")
        try {
            for (info in mgr.devices) {
                if (info.inputPortCount > 0 && info.outputPortCount > 0) seen[info.id] = info
            }
        } catch (_: Exception) {}
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                for (info in mgr.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM)) {
                    if (info.inputPortCount > 0 && info.outputPortCount > 0) seen.putIfAbsent(info.id, info)
                }
            } catch (_: Exception) {}
        }
        return seen.values.toList()
    }

    fun diagnostics(): String {
        val sb = StringBuilder()
        val mDevs = listMidiManagerDevices()
        val uDevs = usbManager?.deviceList?.values?.toList() ?: emptyList()
        sb.append("Android MIDI: ").append(mDevs.size).append(" puerto(s) · USB Host: ").append(uDevs.size).append(" disp.")
        for (m in mDevs) {
            val nm = m.properties.getString(MidiDeviceInfo.PROPERTY_NAME)
                ?: m.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
                ?: "MIDI #${m.id}"
            sb.append("\n• MIDI #%d: %s (in=%d, out=%d)".format(m.id, nm, m.inputPortCount, m.outputPortCount))
        }
        for (d in uDevs) {
            val ifDesc = (0 until d.interfaceCount).joinToString(",") { idx ->
                val inf = d.getInterface(idx)
                "c${inf.interfaceClass}/s${inf.interfaceSubclass}/a${inf.alternateSetting}(ep=${inf.endpointCount})"
            }
            sb.append("\n• USB %04X:%04X %s · perm=%s · [%s]".format(
                d.vendorId, d.productId, (d.productName ?: "").trim(),
                usbManager?.hasPermission(d) == true, ifDesc
            ))
        }
        sb.append("\n• Trace: ").append(lastTraceNote)
            .append(" | tx=").append(txFrameCount.get())
            .append(" rxB=").append(rxByteCount.get())
            .append(" syx=").append(rxSysexCount.get())
            .append(" ok=").append(rxValidFrameCount.get())
        return sb.toString()
    }

    fun listDevices(): JSONArray {
        val arr = JSONArray()

        // 1. Android MidiManager devices FIRST (exact proven v1.7.0 driver, zero popup!)
        for (info in listMidiManagerDevices()) {
            val props = info.properties
            val name = props.getString(MidiDeviceInfo.PROPERTY_NAME)
                ?: props.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
                ?: "USB MIDI #${info.id}"
            val isGp = name.contains("GP-200", true) || name.contains("GP200", true) || name.contains("VALETON", true)
            arr.put(JSONObject().apply {
                put("id", info.id)
                put("name", "$name (MIDI)")
                put("isGp200", isGp)
                put("engine", "midi-mgr")
            })
        }

        // 2. Direct UsbManager devices (shown as secondary option / fallback if MidiManager missed it)
        usbManager?.deviceList?.values?.forEach { dev ->
            val isValeton = dev.vendorId == VALETON_VID
            val isBoot = isValeton && dev.productId == GP200_PID_BOOT
            val hasMidi = findUsbMidiEndpoints(dev) != null
            if (isValeton || hasMidi) {
                val prod = (dev.productName ?: "").trim()
                val mfr = (dev.manufacturerName ?: "").trim()
                val label = when {
                    isBoot -> "Valeton GP-200 (Modo Bootloader — reiniciá normal)"
                    prod.isNotEmpty() -> "$prod (USB Directo)"
                    isValeton -> "Valeton GP-200 (USB Directo)"
                    mfr.isNotEmpty() -> "$mfr USB-MIDI (Directo)"
                    else -> "USB-MIDI %04X:%04X".format(dev.vendorId, dev.productId)
                }
                arr.put(JSONObject().apply {
                    put("id", USB_ID_OFFSET + dev.deviceId)
                    put("name", label)
                    put("isGp200", isValeton && !isBoot)
                    put("isBootloader", isBoot)
                    put("engine", "usb-bulk")
                    put("hasPermission", usbManager.hasPermission(dev))
                })
            }
        }
        return arr
    }

    private fun requestUsbPermissionSync(mgr: UsbManager, dev: UsbDevice): Boolean {
        if (mgr.hasPermission(dev)) return true
        val latch = CountDownLatch(1)
        var granted = false
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, intent: Intent?) {
                if (intent?.action == ACTION_USB_PERM) {
                    granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) || mgr.hasPermission(dev)
                    latch.countDown()
                }
            }
        }
        val filter = IntentFilter(ACTION_USB_PERM)
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                context.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                context.registerReceiver(receiver, filter)
            }
            val permIntent = Intent(ACTION_USB_PERM).setPackage(context.packageName)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            val pi = PendingIntent.getBroadcast(context, dev.deviceId and 0x7FFF, permIntent, flags)
            mgr.requestPermission(dev, pi)
            val deadline = SystemClock.elapsedRealtime() + 20_000L
            while (SystemClock.elapsedRealtime() < deadline) {
                if (mgr.hasPermission(dev)) { granted = true; break }
                if (latch.await(200, TimeUnit.MILLISECONDS)) break
            }
        } catch (_: Exception) {
        } finally {
            try { context.unregisterReceiver(receiver) } catch (_: Exception) {}
        }
        return granted || mgr.hasPermission(dev)
    }

    private fun connectMidiManagerLocked(target: MidiDeviceInfo): Pair<Boolean, String> {
        val mgr = midiManager ?: return false to "Este Android no soporta MIDI por USB."
        val latch = CountDownLatch(1)
        val timedOut = AtomicBoolean(false)
        val openedRef = java.util.concurrent.atomic.AtomicReference<MidiDevice?>(null)
        try {
            mgr.openDevice(target, { dev ->
                if (timedOut.get()) {
                    try { dev?.close() } catch (_: Exception) {}
                } else {
                    openedRef.set(dev)
                }
                latch.countDown()
            }, mainHandler)
        } catch (e: Exception) {
            lastTraceNote = "MidiManager openDevice err: ${e.message}"
            return false to "No se pudo abrir Android MIDI (${e.message})."
        }

        if (!latch.await(3, TimeUnit.SECONDS) || openedRef.get() == null) {
            timedOut.set(true)
            val late = openedRef.getAndSet(null)
            if (late != null) try { late.close() } catch (_: Exception) {}
            lastTraceNote = "MidiManager openDevice timeout/null (#${target.id})"
            return false to "No se pudo abrir el puerto USB-MIDI de la GP-200."
        }
        val dev = openedRef.get()!!
        val inPortNum = target.ports.firstOrNull { it.type == MidiDeviceInfo.PortInfo.TYPE_INPUT }?.portNumber ?: 0
        val outPortNum = target.ports.firstOrNull { it.type == MidiDeviceInfo.PortInfo.TYPE_OUTPUT }?.portNumber ?: 0
        val inp = dev.openInputPort(inPortNum)
        val outp = dev.openOutputPort(outPortNum)
        if (inp == null || outp == null) {
            try { inp?.close() } catch (_: Exception) {}
            try { outp?.close() } catch (_: Exception) {}
            try { dev.close() } catch (_: Exception) {}
            lastTraceNote = "MidiManager port busy (in=$inPortNum out=$outPortNum)"
            return false to "Puerto MIDI ocupado en la GP-200."
        }
        outp.connect(object : MidiReceiver() {
            override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
                try { feedMidiBytes(msg, offset, count) } catch (_: Exception) {}
            }
        })
        midiDevice = dev
        inPort = inp
        outPort = outp
        connectedEngine = "midi-mgr"
        connectedName = target.properties.getString(MidiDeviceInfo.PROPERTY_NAME)
            ?: target.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
            ?: "Valeton GP-200 USB"
        lastTraceNote = "MidiManager abierto (#${target.id} in=$inPortNum out=$outPortNum)"
        return true to "Conectado directo por USB a $connectedName"
    }

    private fun connectUsbBulkLocked(dev: UsbDevice): Pair<Boolean, String> {
        val mgr = usbManager ?: return false to "Este teléfono no expone UsbManager."
        if (dev.vendorId == VALETON_VID && dev.productId == GP200_PID_BOOT) {
            lastTraceNote = "GP-200 en Bootloader 84EF:002B"
            return false to "La GP-200 está en Modo Bootloader/Update. Apagala y prendela normal para editar."
        }
        val epTriple = findUsbMidiEndpoints(dev)
            ?: run {
                lastTraceNote = "USB %04X:%04X sin endpoints MIDI".format(dev.vendorId, dev.productId)
                return false to "El dispositivo USB (%04X:%04X) no expuso endpoints MIDI compatibles.".format(dev.vendorId, dev.productId)
            }

        if (!requestUsbPermissionSync(mgr, dev)) {
            lastTraceNote = "Permiso USB denegado"
            return false to "Permiso USB denegado. Aceptá el diálogo de Android para conectar la GP-200."
        }
        val conn = mgr.openDevice(dev)
            ?: run {
                lastTraceNote = "openDevice() devolvió null"
                return false to "No se pudo abrir la conexión USB OTG con la GP-200."
            }

        val (intf, epOut, epIn) = epTriple
        var claimed = conn.claimInterface(intf, true)
        if (!claimed) {
            try { Thread.sleep(160) } catch (_: Exception) {}
            claimed = conn.claimInterface(intf, true)
        }
        if (!claimed) {
            try { conn.close() } catch (_: Exception) {}
            lastTraceNote = "claimInterface(${intf.id}) falló"
            return false to "No se pudo reclamar la interfaz USB-MIDI (¿otra app la está usando?)."
        }
        // Always select interface (even altSetting 0) to reset endpoint DATA0 toggle on Exynos/MediaTek OTG stacks
        try { conn.setInterface(intf) } catch (_: Exception) {}

        // Drain any stale endpoint bytes left in host controller FIFO
        try {
            val drainBuf = ByteArray(maxOf(64, epIn.maxPacketSize))
            for (k in 0 until 4) {
                if (conn.bulkTransfer(epIn, drainBuf, drainBuf.size, 15) <= 0) break
            }
        } catch (_: Exception) {}

        usbConn = conn
        usbIntf = intf
        usbEpOut = epOut
        usbEpIn = epIn
        usbConnectedDeviceId = dev.deviceId
        connectedEngine = "usb-bulk"
        connectedName = (dev.productName ?: "").trim().ifEmpty { "Valeton GP-200" }
        lastTraceNote = "USB Bulk abierto (if=${intf.id}/a${intf.alternateSetting} out=${epOut.maxPacketSize} in=${epIn.maxPacketSize})"
        startUsbBulkReaderLocked(conn, epIn, dev.deviceId)
        // Give RX thread + USB host controller a moment to arm bulk IN before firing first SysEx
        try { Thread.sleep(120) } catch (_: Exception) {}
        return true to "Conectado directo por USB-C a $connectedName"
    }

    private fun startUsbBulkReaderLocked(conn: UsbDeviceConnection, epIn: UsbEndpoint, devId: Int) {
        usbRxRunning.set(true)
        val pktSz = maxOf(64, epIn.maxPacketSize)
        val t = Thread({
            val buf = ByteArray(pktSz)
            val midiBatch = ByteArray(pktSz)
            var consecutiveErrors = 0
            var lastPresenceCheckMs = SystemClock.elapsedRealtime()
            while (usbRxRunning.get()) {
                val n = try {
                    conn.bulkTransfer(epIn, buf, buf.size, 150)
                } catch (_: Exception) {
                    -2
                }
                if (n < 0) {
                    val nowMs = SystemClock.elapsedRealtime()
                    if (n == -2 || nowMs - lastPresenceCheckMs >= 1500L) {
                        lastPresenceCheckMs = nowMs
                        val stillPresent = try {
                            usbManager?.deviceList?.values?.any { it.deviceId == devId } == true
                        } catch (_: Exception) { false }
                        if (!stillPresent || n == -2) {
                            consecutiveErrors++
                        } else {
                            consecutiveErrors = 0
                        }
                        if (!stillPresent && consecutiveErrors >= 2) {
                            usbRxRunning.set(false)
                            if (usbConnectedDeviceId == devId) {
                                lastTraceNote = "Cable USB desconectado"
                                mainHandler.post { onConnectionLost?.invoke("GP-200 desconectada del puerto USB-C") }
                            }
                            break
                        }
                        if (consecutiveErrors > 0) {
                            try { Thread.sleep(25) } catch (_: Exception) {}
                        }
                    }
                    continue
                }
                consecutiveErrors = 0
                if (n == 0) continue
                var outLen = 0
                var i = 0
                while (i + 4 <= n) {
                    val cin = buf[i].toInt() and 0x0F
                    val cnt = when (cin) {
                        0x04, 0x07 -> 3
                        0x06 -> 2
                        0x05, 0x0F -> 1
                        else -> 0
                    }
                    if (cnt > 0 && outLen + cnt <= midiBatch.size) {
                        System.arraycopy(buf, i + 1, midiBatch, outLen, cnt)
                        outLen += cnt
                    }
                    i += 4
                }
                if (outLen > 0) feedMidiBytes(midiBatch, 0, outLen)
            }
        }, "GP200-USB-RX")
        t.isDaemon = true
        t.priority = Thread.MAX_PRIORITY - 1
        usbRxThread = t
        t.start()
    }

    /** Fast bidirectional handshake to verify SysEx actually flows on the opened transport. */
    private fun probeAliveLocked(): Boolean {
        initialPresetRaw = null
        // 1. Identity query (0x2001) with 1 quick retry — some Android OTG hosts drop the first bulk packet after claim
        usbIdentityHex = ""
        for (attempt in 0 until 2) {
            try {
                val idRecs = exchangeRecords(0x11, listOf(0x2001 to ByteArray(0)), 750) { list ->
                    list.any { it.first == 0x2001 }
                }
                if (idRecs != null) {
                    val idBytes = idRecs.firstOrNull { it.first == 0x2001 }?.second
                    if (idBytes != null && idBytes.isNotEmpty()) {
                        usbIdentityHex = idBytes.joinToString("") { "%02x".format(it.toInt() and 0xFF) }
                    }
                    lastTraceNote = "Handshake OK ($connectedEngine, try=${attempt + 1})"
                    return true
                }
            } catch (_: Exception) {}
            if (attempt == 0) {
                try { Thread.sleep(150) } catch (_: Exception) {}
            }
        }

        // 2. Fallback: request active preset directly (also warms cache for immediate /api/state!)
        try {
            synchronized(rxLock) {
                asmBuf = null
                rxQueue.clear()
            }
            sendRawSysex(buildActivePresetReqFrame())
            val deadline = SystemClock.elapsedRealtime() + 1150L
            synchronized(rxLock) {
                while (true) {
                    val frame = rxQueue.removeFirstOrNull()
                    if (frame != null) {
                        if (frame.cmd == 0x12 && frame.payload.size >= 100) {
                            if (!frame.wasPartial) initialPresetRaw = frame.payload
                            lastTraceNote = "Handshake preset OK ($connectedEngine, ${frame.payload.size}B)"
                            return true
                        }
                        continue
                    }
                    val rem = deadline - SystemClock.elapsedRealtime()
                    if (rem <= 0) break
                    rxLock.wait(rem)
                }
            }
        } catch (_: Exception) {}
        lastTraceNote = "Handshake mudo en $connectedEngine (tx=${txFrameCount.get()} rx=${rxByteCount.get()}B)"
        return false
    }

    fun connect(preferredId: Int = -1): Pair<Boolean, String> {
        // Request USB permission BEFORE acquiring ioLock so the 20s Android dialog never blocks disconnect/ANR!
        val mgr = usbManager
        if (mgr != null) {
            val preDevs = mgr.deviceList?.values?.filter {
                it.vendorId == VALETON_VID || findUsbMidiEndpoints(it) != null
            } ?: emptyList()
            val preTarget = if (preferredId >= USB_ID_OFFSET) {
                preDevs.firstOrNull { USB_ID_OFFSET + it.deviceId == preferredId }
            } else if (preferredId < 0) {
                preDevs.firstOrNull { it.vendorId == VALETON_VID && it.productId != GP200_PID_BOOT }
                    ?: preDevs.firstOrNull { findUsbMidiEndpoints(it) != null }
            } else null
            if (preTarget != null && !mgr.hasPermission(preTarget) && listMidiManagerDevices().none { isGp200MidiInfo(it) }) {
                requestUsbPermissionSync(mgr, preTarget)
            }
        }
        /** Request USB permission WITHOUT holding ioLock so Android's 20s popup never stalls UI/disconnect. */
        fun ensureUsbPermUnlocked(dev: UsbDevice): Boolean {
            val m = usbManager ?: return false
            if (m.hasPermission(dev)) return true
            ioLock.unlock()
            return try {
                requestUsbPermissionSync(m, dev)
            } finally {
                ioLock.lock()
            }
        }

        ioLock.lock()
        try {
            disconnectLocked()
            txFrameCount.set(0)
            rxByteCount.set(0)
            rxSysexCount.set(0)
            rxValidFrameCount.set(0)

            val midiInfos = listMidiManagerDevices()
            val usbDevs = usbManager?.deviceList?.values?.filter {
                it.vendorId == VALETON_VID || findUsbMidiEndpoints(it) != null
            } ?: emptyList()

            val valetonUsb = usbDevs.firstOrNull { it.vendorId == VALETON_VID && it.productId != GP200_PID_BOOT }
            val anyUsb = valetonUsb ?: usbDevs.firstOrNull { findUsbMidiEndpoints(it) != null }

            // Explicit selection from device list
            if (preferredId >= USB_ID_OFFSET) {
                val targetUsb = usbDevs.firstOrNull { USB_ID_OFFSET + it.deviceId == preferredId }
                if (targetUsb != null) {
                    if (!ensureUsbPermUnlocked(targetUsb)) {
                        lastTraceNote = "Permiso USB denegado"
                        return false to "Permiso USB denegado. Aceptá el diálogo de Android para conectar la GP-200."
                    }
                    val r = connectUsbBulkLocked(targetUsb)
                    if (r.first) {
                        var alive = probeAliveLocked()
                        if (!alive) {
                            try { Thread.sleep(240) } catch (_: Exception) {}
                            alive = probeAliveLocked()
                        }
                        if (alive) {
                            try { probeModProfileLocked() } catch (_: Exception) {}
                            return true to "Conectado directo por USB-C a $connectedName (${fwModeLabel()})"
                        }
                        return true to "Conectado por USB-C a $connectedName (esperando respuesta SysEx)"
                    }
                    return r
                }
            } else if (preferredId >= 0) {
                val targetMm = midiInfos.firstOrNull { it.id == preferredId }
                if (targetMm != null) {
                    val r = connectMidiManagerLocked(targetMm)
                    if (r.first) {
                        if (probeAliveLocked()) {
                            try { probeModProfileLocked() } catch (_: Exception) {}
                            return true to "Conectado directo por USB a $connectedName (${fwModeLabel()})"
                        }
                        // Explicit MidiManager stayed silent — auto-fallback to USB Direct if Valeton USB is present!
                        if (anyUsb != null) {
                            disconnectLocked()
                            if (!ensureUsbPermUnlocked(anyUsb)) {
                                lastTraceNote = "Permiso USB denegado en fallback"
                                return false to "Permiso USB denegado. Aceptá el diálogo de Android para conectar la GP-200."
                            }
                            try { Thread.sleep(220) } catch (_: Exception) {}
                            val fb = connectUsbBulkLocked(anyUsb)
                            if (fb.first) {
                                var alive = probeAliveLocked()
                                if (!alive) {
                                    try { Thread.sleep(240) } catch (_: Exception) {}
                                    alive = probeAliveLocked()
                                }
                                if (alive) {
                                    try { probeModProfileLocked() } catch (_: Exception) {}
                                    return true to "Conectado por USB Directo a $connectedName (${fwModeLabel()})"
                                }
                                return true to "Conectado por USB Directo a $connectedName (esperando respuesta SysEx)"
                            }
                            return fb
                        }
                    }
                    return r
                }
            }

            // Auto-detect with verified SysEx handshake + automatic MidiManager -> USB Bulk fallback!
            // 1) Android MidiManager first (zero popup when kernel snd-usb-audio works properly)
            val valetonMm = midiInfos.firstOrNull { isGp200MidiInfo(it) }
            val autoMm = valetonMm ?: if (valetonUsb == null) midiInfos.firstOrNull() else null
            if (autoMm != null) {
                val mmRes = connectMidiManagerLocked(autoMm)
                if (mmRes.first) {
                    if (probeAliveLocked()) {
                        try { probeModProfileLocked() } catch (_: Exception) {}
                        return true to "Conectado directo por USB a $connectedName (${fwModeLabel()})"
                    }
                    // MidiManager opened port but SysEx didn't answer (common on Samsung/Xiaomi/Android 13-15):
                    // automatically close MidiManager and fall back to Direct USB Bulk!
                    if (anyUsb != null) {
                        disconnectLocked()
                        if (!ensureUsbPermUnlocked(anyUsb)) {
                            lastTraceNote = "Permiso USB denegado en fallback"
                            return false to "Permiso USB denegado. Aceptá el diálogo de Android para conectar la GP-200."
                        }
                        try { Thread.sleep(220) } catch (_: Exception) {}
                    } else {
                        try { probeModProfileLocked() } catch (_: Exception) {}
                        return mmRes
                    }
                }
            }

            // 2) Direct UsbManager USB-MIDI Bulk (universal Android OTG driver)
            if (anyUsb != null) {
                if (!ensureUsbPermUnlocked(anyUsb)) {
                    lastTraceNote = "Permiso USB denegado"
                    return false to "Permiso USB denegado. Aceptá el diálogo de Android para conectar la GP-200."
                }
                val bulkRes = connectUsbBulkLocked(anyUsb)
                if (bulkRes.first) {
                    var alive = probeAliveLocked()
                    if (!alive) {
                        try { Thread.sleep(240) } catch (_: Exception) {}
                        alive = probeAliveLocked()
                    }
                    if (alive) {
                        try { probeModProfileLocked() } catch (_: Exception) {}
                        return true to "Conectado por USB-C a $connectedName (${fwModeLabel()})"
                    }
                    // Keep port open so readActivePresetRaw can attempt wake-up retry once
                    return bulkRes
                }
                return bulkRes
            }

            if (usbDevs.any { it.vendorId == VALETON_VID && it.productId == GP200_PID_BOOT }) {
                lastTraceNote = "Bootloader detectado"
                return false to "La GP-200 está en Modo Bootloader/Update. Reiniciala normalmente."
            }

            lastTraceNote = "0 dispositivos USB/MIDI detectados por Android"
            return false to "No se detectó la GP-200 por USB-C OTG. Conectá el cable OTG a la pedalera y revisá que esté encendida."
        } finally {
            ioLock.unlock()
        }
    }

    fun disconnect() {
        ioLock.lock()
        try {
            disconnectLocked()
        } finally {
            ioLock.unlock()
        }
    }

    /** Non-blocking fast teardown for Activity.onDestroy() so the Main UI thread never ANRs on ioLock. */
    fun disconnectNow() {
        usbRxRunning.set(false)
        usbConnectedDeviceId = -1
        if (ioLock.tryLock()) {
            try {
                disconnectLocked()
            } finally {
                ioLock.unlock()
            }
            return
        }
        // Fallback: force-close open handles without blocking the UI thread
        try { usbConn?.close() } catch (_: Exception) {}
        try { outPort?.close() } catch (_: Exception) {}
        try { inPort?.close() } catch (_: Exception) {}
        try { midiDevice?.close() } catch (_: Exception) {}
        usbConn = null; usbIntf = null; usbEpOut = null; usbEpIn = null
        outPort = null; inPort = null; midiDevice = null
        synchronized(rxLock) { rxLock.notifyAll() }
    }

    private fun disconnectLocked() {
        usbRxRunning.set(false)
        usbConnectedDeviceId = -1
        try { usbRxThread?.join(350) } catch (_: Exception) {}
        usbRxThread = null
        try {
            val c = usbConn
            val i = usbIntf
            if (c != null && i != null) c.releaseInterface(i)
            c?.close()
        } catch (_: Exception) {}
        usbConn = null
        usbIntf = null
        usbEpOut = null
        usbEpIn = null

        try { outPort?.close() } catch (_: Exception) {}
        try { inPort?.close() } catch (_: Exception) {}
        try { midiDevice?.close() } catch (_: Exception) {}
        outPort = null
        inPort = null
        midiDevice = null
        connectedName = ""
        connectedEngine = ""
        initialPresetRaw = null
        lastPollSig = ""
        usbCapabilities = 0
        usbMaxChunk = 160
        usbGpForgeActive = false
        usbGpForgeVer = 0
        usbGpForgeDspPermille = -1
        usbGpSnapInfo = null
        usbGpSnapTapTempo = "preset"
        usbGpSnapGuestsByBlock.clear()
        usbGpSnapSceneMode = false
        usbGpSnapActiveScene = null
        for (k in 0 until 4) usbGpSnapSceneNames[k] = null
        usbGpSnapSavedMask = 0
        usbGpSnapCachedSlot = -1
        usbDualChain = null
        usbSceneStatus = null
        usbCabMap = null
        for (i in 0 until 20) usbUserIrs[i] = Triple(i, 1, "")
        for (i in 0 until 32) usbNamSlots[i] = Pair(false, "")
        synchronized(sysexLock) {
            inSysex = false
            sysexBuf.reset()
        }
        synchronized(rxLock) {
            asmBuf = null
            asmCmd = -1
            asmTotal = 0
            asmReceived = 0
            rxQueue.clear()
            rxLock.notifyAll()
        }
    }

    private fun feedMidiBytes(data: ByteArray, offset: Int, count: Int) {
        val end = minOf(data.size, offset + count)
        if (end <= offset) return
        rxByteCount.addAndGet(end - offset)
        val completedFrames = mutableListOf<ByteArray>()
        synchronized(sysexLock) {
            for (i in offset until end) {
                val b = data[i].toInt() and 0xFF
                if (b == 0xF0) {
                    sysexBuf.reset()
                    sysexBuf.write(b)
                    inSysex = true
                } else if (inSysex) {
                    if (b == 0xF7) {
                        sysexBuf.write(b)
                        inSysex = false
                        rxSysexCount.incrementAndGet()
                        completedFrames.add(sysexBuf.toByteArray())
                    } else if (b < 0x80) {
                        sysexBuf.write(b)
                    } else {
                        if (b < 0xF8) inSysex = false
                    }
                }
            }
        }
        for (frame in completedFrames) {
            handleSysexFrame(frame)
        }
    }

    private fun handleSysexFrame(frame: ByteArray) {
        if (frame.size < 14 || frame[0] != 0xF0.toByte() || frame[frame.size - 1] != 0xF7.toByte()) return
        for (i in MAGIC.indices) {
            if (frame[1 + i] != MAGIC[i]) return
        }
        val cmd = frame[8].toInt() and 0x7F
        val total = (frame[9].toInt() and 0x7F) + 128 * (frame[10].toInt() and 0x7F)
        val off = (frame[11].toInt() and 0x7F) + 128 * (frame[12].toInt() and 0x7F)
        val nibLen = frame.size - 14
        if (nibLen <= 0 || nibLen % 2 != 0 || total <= 0) return
        val byteLen = nibLen / 2
        if (off + byteLen > total) return
        rxValidFrameCount.incrementAndGet()

        val chunk = ByteArray(byteLen)
        for (i in 0 until byteLen) {
            val hi = frame[13 + 2 * i].toInt() and 0x0F
            val lo = frame[14 + 2 * i].toInt() and 0x0F
            chunk[i] = ((hi shl 4) or lo).toByte()
        }

        synchronized(rxLock) {
            if (off == 0 || asmBuf == null || asmCmd != cmd || asmTotal != total) {
                asmCmd = cmd
                asmTotal = total
                asmBuf = ByteArray(total)
                asmReceived = 0
            }
            System.arraycopy(chunk, 0, asmBuf!!, off, byteLen)
            asmReceived += byteLen
            if (off + byteLen >= total) {
                if (rxQueue.size >= 32) rxQueue.removeFirst()
                rxQueue.addLast(CompletedSysex(cmd, asmBuf!!.copyOf(), asmReceived < total))
                asmBuf = null
                rxLock.notifyAll()
            }
        }
    }

    private fun encodeFrames(cmd: Int, records: List<Pair<Int, ByteArray>>): List<ByteArray> {
        val payload = ByteArrayOutputStream()
        for ((rtype, v) in records) {
            val hdr = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN)
                .putShort(rtype.toShort()).putShort(v.size.toShort()).array()
            payload.write(hdr)
            payload.write(v)
        }
        val all = payload.toByteArray()
        val total = all.size
        val frames = mutableListOf<ByteArray>()
        var off = 0
        while (off < total) {
            val end = minOf(total, off + 183)
            val chunkLen = end - off
            val out = ByteArray(14 + chunkLen * 2)
            out[0] = 0xF0.toByte()
            System.arraycopy(MAGIC, 0, out, 1, MAGIC.size)
            out[8] = (cmd and 0x7F).toByte()
            out[9] = (total and 0x7F).toByte()
            out[10] = ((total shr 7) and 0x7F).toByte()
            out[11] = (off and 0x7F).toByte()
            out[12] = ((off shr 7) and 0x7F).toByte()
            for (i in 0 until chunkLen) {
                val b = all[off + i].toInt() and 0xFF
                out[13 + 2 * i] = (b shr 4).toByte()
                out[14 + 2 * i] = (b and 0x0F).toByte()
            }
            out[out.size - 1] = 0xF7.toByte()
            frames.add(out)
            off = end
        }
        return frames
    }

    private fun packSysexToUsbMidi(frame: ByteArray): ByteArray {
        val pktCount = (frame.size + 2) / 3
        val out = ByteArray(pktCount * 4)
        var src = 0
        var dst = 0
        while (src < frame.size) {
            val rem = frame.size - src
            when {
                rem > 3 -> {
                    out[dst] = 0x04
                    out[dst + 1] = frame[src]
                    out[dst + 2] = frame[src + 1]
                    out[dst + 3] = frame[src + 2]
                    src += 3
                }
                rem == 3 -> {
                    out[dst] = 0x07
                    out[dst + 1] = frame[src]
                    out[dst + 2] = frame[src + 1]
                    out[dst + 3] = frame[src + 2]
                    src += 3
                }
                rem == 2 -> {
                    out[dst] = 0x06
                    out[dst + 1] = frame[src]
                    out[dst + 2] = frame[src + 1]
                    out[dst + 3] = 0
                    src += 2
                }
                else -> {
                    out[dst] = 0x05
                    out[dst + 1] = frame[src]
                    out[dst + 2] = 0
                    out[dst + 3] = 0
                    src += 1
                }
            }
            dst += 4
        }
        return out
    }

    private fun sendRawSysex(frame: ByteArray) {
        synchronized(txLock) {
            txFrameCount.incrementAndGet()
            val inp = inPort
            if (inp != null) {
                // Exact proven v1.7.0 path: send complete SysEx frame atomically to MidiInputPort!
                inp.send(frame, 0, frame.size)
                return
            }
            val conn = usbConn
            val epOut = usbEpOut
            if (conn != null && epOut != null) {
                val usbBuf = packSysexToUsbMidi(frame)
                var off = 0
                val maxChunk = if (epOut.maxPacketSize in 4..64) (epOut.maxPacketSize / 4) * 4 else 64
                while (off < usbBuf.size) {
                    val len = minOf(maxChunk, usbBuf.size - off)
                    val slice = if (off == 0 && len == usbBuf.size) usbBuf else usbBuf.copyOfRange(off, off + len)
                    val sent = conn.bulkTransfer(epOut, slice, len, 1200)
                    if (sent < 0) throw IllegalStateException("Error enviando SysEx por USB OTG (cable desconectado).")
                    off += len
                    if (off < usbBuf.size) {
                        try { Thread.sleep(1) } catch (_: Exception) {}
                    }
                }
                return
            }
            throw IllegalStateException("GP-200 USB no conectada.")
        }
    }

    private fun sendMidiCcRaw(cc: Int, value: Int, ch0: Int = 0) {
        synchronized(txLock) {
            val status = (0xB0 or (ch0 and 0x0F)).toByte()
            val inp = inPort
            if (inp != null) {
                inp.send(byteArrayOf(status, (cc and 0x7F).toByte(), (value and 0x7F).toByte()), 0, 3)
                return
            }
            val conn = usbConn
            val epOut = usbEpOut
            if (conn != null && epOut != null) {
                val pkt = byteArrayOf(0x0B, status, (cc and 0x7F).toByte(), (value and 0x7F).toByte())
                val written = conn.bulkTransfer(epOut, pkt, 4, 800)
                if (written < 0) throw IllegalStateException("Error enviando MIDI CC por USB (desconectado).")
                return
            }
            throw IllegalStateException("GP-200 USB no conectada.")
        }
    }

    private fun sendFrames(frames: List<ByteArray>) {
        for (f in frames) {
            sendRawSysex(f)
            if (frames.size > 1) Thread.sleep(10)
        }
    }

    private fun writeRecords(records: List<Pair<Int, ByteArray>>) {
        sendFrames(encodeFrames(0x12, records))
    }

    private fun readSavedSlotRecordsLocked(slot: Int): List<Pair<Int, ByteArray>> {
        val s = slot.coerceIn(0, 255)
        val ctx = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(1).putShort(s.toShort()).array()
        val rng = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(s.toShort()).putShort(s.toShort()).array()
        var lastErr: Exception? = null
        for (attempt in 0 until 2) {
            try {
                val recs = exchangeRecords(0x11, listOf(0 to ctx, 1 to rng), 2600L) { rs ->
                    val hasGen = rs.any { it.first == 2 && it.second.size == 88 && (ByteBuffer.wrap(it.second).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == s }
                    val effCnt = rs.count { it.first == 20 && it.second.size == 68 }
                    hasGen && effCnt == 11
                } ?: throw RuntimeException("Timeout leyendo preset guardado en slot $s.")
                return recs.filter { it.first != 0 && it.first != 1 }
            } catch (e: Exception) {
                lastErr = e
                Thread.sleep(70L * (attempt + 1))
            }
        }
        throw lastErr ?: RuntimeException("No se pudo leer el preset guardado en slot $s.")
    }

    private fun writeSavedSlotRecordsLocked(targetSlot: Int, recs: List<Pair<Int, ByteArray>>) {
        val slot = targetSlot.coerceIn(0, 255)
        val out = mutableListOf<Pair<Int, ByteArray>>()
        val ctrls = HashMap<Int, ByteArray>()
        for ((rtype, rawVal) in recs) {
            val buf = rawVal.copyOf()
            if ((rtype == 2 || rtype == 8) && buf.size >= 2) {
                ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
            }
            if (rtype == 15 && buf.isNotEmpty()) {
                ctrls[buf[0].toInt() and 0xFF] = buf
                continue
            }
            out.add(rtype to buf)
        }
        for (idx in 0 until 8) {
            val c = ctrls[idx] ?: ByteArray(8).also { it[0] = idx.toByte() }
            out.add(15 to c)
        }
        val ctx = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).put(1.toByte()).put(0.toByte()).putShort(slot.toShort()).array()
        val rng = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(slot.toShort()).putShort(slot.toShort()).array()
        val all = ArrayList<Pair<Int, ByteArray>>(out.size + 2)
        all.add(0 to ctx)
        all.add(1 to rng)
        all.addAll(out)
        writeRecords(all)
        Thread.sleep(150)
    }

    @Volatile private var lastOrgUndoKind: String? = null
    @Volatile private var lastOrgUndoLabel: String = ""
    @Volatile private var lastOrgUndoSlots: Map<Int, List<Pair<Int, ByteArray>>>? = null
    @Volatile private var lastOrgUndoSelectSlot: Int = 0
    @Volatile private var lastOrgUndoSceneSnap: ByteArray? = null
    @Volatile private var lastOrgUndoSlotScenes: Map<Int, ByteArray> = emptyMap()

    private fun sceneSnapshotCrc(buf: ByteArray): Int {
        val tmp = buf.copyOf()
        tmp[36] = 0; tmp[37] = 0; tmp[38] = 0; tmp[39] = 0
        return crc32Bytes(tmp)
    }

    private fun readMx42SceneSnapshotLocked(): Pair<ByteArray, Int> {
        val r0 = mxeRequest(2, 0, timeoutMs = 1800L)
            ?: throw RuntimeException("No se pudo iniciar lectura de Escenas MX42.")
        if (r0.status != 0 || r0.arg0 != 4144 || r0.arg1 == 0) {
            throw RuntimeException("Este firmware no devolvió un snapshot de Escenas MX42 válido (status=${r0.status}).")
        }
        val rev = r0.revision
        val token = r0.arg1
        val buf = ByteArray(4144)
        var off = 0
        while (off < 4144) {
            val part = mxeRequest(2, 1, revision = rev, arg0 = off, arg1 = token, timeoutMs = 1800L)
                ?: throw RuntimeException("Timeout leyendo bloque de Escenas en offset $off.")
            if (part.status != 0 || part.payload.isEmpty() || off + part.payload.size > 4144) {
                throw RuntimeException("Error leyendo Escenas MX42 en offset $off (status=${part.status}).")
            }
            System.arraycopy(part.payload, 0, buf, off, part.payload.size)
            off += part.payload.size
        }
        if (sceneSnapshotCrc(buf) != rev) {
            throw RuntimeException("CRC de Escenas MX42 inválido.")
        }
        return buf to rev
    }

    private fun commitMx42SceneSnapshotLocked(snap: ByteArray) {
        val (curSnap, liveRev) = readMx42SceneSnapshotLocked()
        val finalSnap = if (snap.size == 4144 && curSnap.size == 4144) {
            val out = curSnap.copyOf()
            val bakPres = ByteBuffer.wrap(snap).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
            val bb = ByteBuffer.wrap(out).order(ByteOrder.LITTLE_ENDIAN)
            if (bakPres == 15) {
                for (sc in 0 until 4) {
                    val base = 160 + sc * 664
                    System.arraycopy(snap, base, out, base, 10 * 60)
                    System.arraycopy(snap, base + 10 * 60 + 4, out, base + 10 * 60 + 4, 664 - (10 * 60 + 4))
                }
                bb.putInt(24, 15)
            } else {
                java.util.Arrays.fill(out, 160, 2816, 0.toByte())
                bb.putInt(24, 0)
                bb.putInt(28, 255)
            }
            bb.putInt(36, sceneSnapshotCrc(out))
            out
        } else snap
        val chunk = maxOf(64, usbMaxChunk)
        val b0 = mxeRequest(2, 2, revision = liveRev, arg0 = finalSnap.size, timeoutMs = 2000L)
            ?: throw RuntimeException("Timeout iniciando commit de Escenas.")
        if (b0.status != 0 || b0.arg1 == 0) {
            throw RuntimeException("La GP-200 rechazó actualizar Escenas (status=${b0.status}).")
        }
        val token = b0.arg1
        var off = 0
        while (off < finalSnap.size) {
            val end = minOf(finalSnap.size, off + chunk)
            val part = finalSnap.copyOfRange(off, end)
            val cr = mxeRequest(2, 3, revision = liveRev, arg0 = off, arg1 = token, payload = part, timeoutMs = 2000L)
                ?: throw RuntimeException("Timeout enviando bloque de Escenas en offset $off.")
            if (cr.status != 0) throw RuntimeException("Bloque de Escenas rechazado en offset $off (status=${cr.status}).")
            off = end
        }
        val cm = mxeRequest(2, 4, revision = liveRev, arg0 = 0, arg1 = token, timeoutMs = 2500L)
            ?: throw RuntimeException("Timeout confirmando Escenas.")
        if (cm.status != 0) throw RuntimeException("Commit de Escenas rechazado (status=${cm.status}).")
        Thread.sleep(80)
        // Flush restored MX42 RAM scene bank permanently into Flash (TLV 0x2003)
        try {
            val targetSlot = if (curSnap.size >= 20) ByteBuffer.wrap(curSnap).order(ByteOrder.LITTLE_ENDIAN).getInt(16).coerceIn(0, 255) else activeSlot
            val nm = activeName.trim().take(16).ifEmpty { "Preset" }
            val sv = ByteArray(20)
            ByteBuffer.wrap(sv).order(ByteOrder.LITTLE_ENDIAN).putShort(0, targetSlot.toShort())
            val nb = nm.toByteArray(Charsets.US_ASCII)
            System.arraycopy(nb, 0, sv, 4, minOf(16, nb.size))
            writeRecords(listOf(0x2003 to sv))
            Thread.sleep(160)
        } catch (_: Exception) {}
    }

    private fun organizeSlotsLocked(
        plan: List<Pair<Int, Int>>,
        readSlots: List<Int>,
        finalSelectSlot: Int,
        label: String,
        includeScenes: Boolean = true,
    ): JSONObject {
        val snap = HashMap<Int, List<Pair<Int, ByteArray>>>()
        val sceneSnaps = HashMap<Int, ByteArray>()
        val canMx42Scenes = includeScenes && ((usbCapabilities and 48) == 48)
        for (s in readSlots.distinct()) {
            snap[s] = readSavedSlotRecordsLocked(s)
            if (canMx42Scenes) {
                try {
                    val selB = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(s.toShort()).array()
                    writeRecords(listOf(0x1008 to selB))
                    Thread.sleep(90)
                    val (scBuf, _) = readMx42SceneSnapshotLocked()
                    val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
                    if (pres != 0) sceneSnaps[s] = scBuf
                } catch (_: Exception) {}
            }
        }
        lastOrgUndoKind = "slots"
        lastOrgUndoLabel = label
        lastOrgUndoSlots = HashMap(snap)
        lastOrgUndoSlotScenes = HashMap(sceneSnaps)
        lastOrgUndoSelectSlot = readSlots.firstOrNull() ?: activeSlot
        val affected = org.json.JSONArray()
        var scenesMoved = 0
        for ((dst, src) in plan) {
            val recs = snap[src] ?: continue
            writeSavedSlotRecordsLocked(dst, recs)
            affected.put(dst)
            val scSrc = sceneSnaps[src]
            if (canMx42Scenes && scSrc != null) {
                try {
                    val selD = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(dst.toShort()).array()
                    writeRecords(listOf(0x1008 to selD))
                    Thread.sleep(90)
                    val patchedSc = scSrc.copyOf()
                    val scBb = ByteBuffer.wrap(patchedSc).order(ByteOrder.LITTLE_ENDIAN)
                    scBb.putInt(16, dst)
                    if (patchedSc.size >= 66) scBb.putShort(64, dst.toShort())
                    scBb.putInt(36, sceneSnapshotCrc(patchedSc))
                    commitMx42SceneSnapshotLocked(patchedSc)
                    scenesMoved++
                } catch (_: Exception) {}
            }
        }
        val sel = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(finalSelectSlot.coerceIn(0, 255).toShort()).array()
        writeRecords(listOf(0x1008 to sel))
        Thread.sleep(120)
        val st = readFullStateLocked()
        return JSONObject().apply {
            put("ok", true)
            put("movedCount", plan.size)
            put("affectedSlots", affected)
            put("scenesMoved", scenesMoved)
            put("canUndo", true)
            put("state", st)
        }
    }

    private fun organizeScenesLocked(action: String, fs: Int, ts: Int): JSONObject {
        if ((usbCapabilities and 48) != 48) {
            throw RuntimeException("Tu firmware actual no soporta reorganizar Escenas por USB-C OTG (requiere Goaltoday MX42/MX43).")
        }
        val (snap, _) = readMx42SceneSnapshotLocked()
        val bb = ByteBuffer.wrap(snap).order(ByteOrder.LITTLE_ENDIAN)
        val origPres = bb.getInt(24)
        if (origPres == 0) {
            throw RuntimeException("Activá Escenas en este preset primero antes de moverlas.")
        }
        lastOrgUndoKind = "mx42_scenes"
        lastOrgUndoLabel = "escenas ${"ABCD"[fs]}→${"ABCD"[ts]}"
        lastOrgUndoSceneSnap = snap.copyOf()

        val chunks = MutableList(4) { k -> snap.copyOfRange(160 + k * 664, 160 + (k + 1) * 664) }
        val presBits = MutableList(4) { k -> (origPres ushr k) and 1 }
        val order = mutableListOf(0, 1, 2, 3)
        when (action) {
            "swap" -> {
                val tmp = chunks[fs]; chunks[fs] = chunks[ts]; chunks[ts] = tmp
                val pb = presBits[fs]; presBits[fs] = presBits[ts]; presBits[ts] = pb
                val ot = order[fs]; order[fs] = order[ts]; order[ts] = ot
            }
            "copy" -> {
                chunks[ts] = chunks[fs].copyOf()
                presBits[ts] = presBits[fs]
            }
            "move" -> {
                val p = chunks.removeAt(fs); chunks.add(ts, p)
                val pb = presBits.removeAt(fs); presBits.add(ts, pb)
                val op = order.removeAt(fs); order.add(ts, op)
            }
            else -> throw IllegalArgumentException("Acción de escena inválida.")
        }
        val patched = snap.copyOf()
        for (k in 0 until 4) {
            System.arraycopy(chunks[k], 0, patched, 160 + k * 664, 664)
        }
        var newPres = origPres and 0xF.inv()
        for (k in 0 until 4) {
            if (presBits[k] != 0) newPres = newPres or (1 shl k)
        }
        val curAct = bb.getInt(28)
        val newAct = if (curAct in 0..3 && action != "copy") order.indexOf(curAct) else curAct
        val pbb = ByteBuffer.wrap(patched).order(ByteOrder.LITTLE_ENDIAN)
        pbb.putInt(24, newPres)
        pbb.putInt(28, newAct)
        pbb.putInt(36, sceneSnapshotCrc(patched))
        commitMx42SceneSnapshotLocked(patched)
        val st = readFullStateLocked()
        return JSONObject().apply {
            put("ok", true)
            put("kind", "scenes")
            put("action", action)
            put("fromScene", fs)
            put("toScene", ts)
            put("fromLetter", "ABCD"[fs].toString())
            put("toLetter", "ABCD"[ts].toString())
            put("canUndo", true)
            put("state", st)
        }
    }

    private fun undoLastOrganizeLocked(): JSONObject {
        val kind = lastOrgUndoKind ?: throw RuntimeException("No hay ningún movimiento reciente para deshacer.")
        val lbl = lastOrgUndoLabel
        if (kind == "slots") {
            val map = lastOrgUndoSlots ?: throw RuntimeException("Sin respaldo en memoria para deshacer.")
            val scMap = lastOrgUndoSlotScenes
            val canMx42Scenes = (usbCapabilities and 48) == 48
            for ((s, recs) in map) {
                writeSavedSlotRecordsLocked(s, recs)
                val prevSc = scMap?.get(s)
                if (canMx42Scenes && prevSc != null) {
                    try {
                        val selS = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(s.toShort()).array()
                        writeRecords(listOf(0x1008 to selS))
                        Thread.sleep(90)
                        commitMx42SceneSnapshotLocked(prevSc)
                    } catch (_: Exception) {}
                }
            }
            val sel = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(lastOrgUndoSelectSlot.coerceIn(0, 255).toShort()).array()
            writeRecords(listOf(0x1008 to sel))
            Thread.sleep(120)
            lastOrgUndoKind = null
            lastOrgUndoSlots = null
            lastOrgUndoSlotScenes = emptyMap()
            val st = readFullStateLocked()
            return JSONObject().apply {
                put("ok", true)
                put("undone", lbl)
                put("canUndo", false)
                put("state", st)
            }
        }
        if (kind == "mx42_scenes") {
            val prevSnap = lastOrgUndoSceneSnap ?: throw RuntimeException("Sin respaldo de Escenas para deshacer.")
            commitMx42SceneSnapshotLocked(prevSnap)
            lastOrgUndoKind = null
            lastOrgUndoSceneSnap = null
            val st = readFullStateLocked()
            return JSONObject().apply {
                put("ok", true)
                put("undone", lbl)
                put("canUndo", false)
                put("state", st)
            }
        }
        throw RuntimeException("Operación de deshacer desconocida.")
    }

    private fun buildActivePresetReqFrame(): ByteArray {
        val reqPayload = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN)
            .putShort(0).putShort(4).putShort(0).putShort(0)
            .putShort(1).putShort(4).putShort(0xFFFF.toShort()).putShort(0)
            .array()
        val frame = ByteArray(14 + reqPayload.size * 2)
        frame[0] = 0xF0.toByte()
        System.arraycopy(MAGIC, 0, frame, 1, MAGIC.size)
        frame[8] = 0x11
        frame[9] = reqPayload.size.toByte()
        frame[10] = 0; frame[11] = 0; frame[12] = 0
        for (i in reqPayload.indices) {
            val b = reqPayload[i].toInt() and 0xFF
            frame[13 + 2 * i] = (b shr 4).toByte()
            frame[14 + 2 * i] = (b and 0x0F).toByte()
        }
        frame[frame.size - 1] = 0xF7.toByte()
        return frame
    }

    private fun readActivePresetRaw(maxAttempts: Int = 3, firstTimeoutMs: Long = 1600L): ByteArray {
        val frame = buildActivePresetReqFrame()
        var bestPartial: ByteArray? = null

        for (attempt in 0 until maxAttempts) {
            if (attempt >= 1) {
                // On retry, poke identity 0x2001 briefly to wake SysEx if silent
                try { sendFrames(encodeFrames(0x11, listOf(0x2001 to ByteArray(0)))); Thread.sleep(50) } catch (_: Exception) {}
            }
            synchronized(rxLock) {
                asmBuf = null
                rxQueue.clear()
            }
            sendRawSysex(frame)

            val deadline = SystemClock.elapsedRealtime() + if (attempt == 0) firstTimeoutMs else 2000L
            synchronized(rxLock) {
                while (true) {
                    val f = rxQueue.removeFirstOrNull()
                    if (f != null) {
                        if (f.cmd == 0x12 && f.payload.size >= 100) {
                            if (!f.wasPartial) {
                                lastTraceNote = "Preset leído OK (${f.payload.size}B, $connectedEngine)"
                                return f.payload
                            }
                            bestPartial = f.payload
                            break
                        }
                        continue
                    }
                    val rem = deadline - SystemClock.elapsedRealtime()
                    if (rem <= 0) break
                    rxLock.wait(rem)
                }
            }
        }
        lastTraceNote = "Lectura de preset incompleta/sin respuesta ($connectedEngine)"
        throw IllegalStateException(
            if (bestPartial != null) "Lectura USB incompleta (${bestPartial!!.size}B). Revisá el cable USB-C OTG e intentá de nuevo."
            else "La GP-200 no respondió al leer el preset por USB ($connectedEngine · tx=${txFrameCount.get()} rx=${rxByteCount.get()}B)."
        )
    }

    private fun parseAndBuildState(raw: ByteArray): JSONObject {
        var at = 0
        while (at + 4 <= raw.size) {
            val bb = ByteBuffer.wrap(raw, at, 4).order(ByteOrder.LITTLE_ENDIAN)
            val rtype = bb.short.toInt() and 0xFFFF
            val sz = bb.short.toInt() and 0xFFFF
            at += 4
            if (at + sz > raw.size) break
            val v = raw.copyOfRange(at, at + sz)
            at += sz

            when (rtype) {
                2 -> if (v.size >= 32) {
                    val b = ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN)
                    activeSlot = b.getShort(0).toInt() and 0xFF
                    activeTempo = b.getShort(2).toInt() and 0xFFFF
                    activeVol = b.getShort(4).toInt() and 0xFFFF
                    val nameBytes = v.copyOfRange(16, minOf(32, v.size))
                    val zero = nameBytes.indexOf(0.toByte())
                    val clean = if (zero >= 0) nameBytes.copyOfRange(0, zero) else nameBytes
                    activeName = String(clean, Charsets.US_ASCII).trim().ifEmpty { "Preset ${activeSlot + 1}" }
                }
                8 -> if (v.size >= 16) {
                    activeChainRaw = v.copyOfRange(0, 16)
                }
                20 -> if (v.size >= 68) {
                    val mod = v[0].toInt() and 0xFF
                    if (mod in 0..10) {
                        activeEnabled[mod] = (v[1].toInt() and 0xFF) != 0
                        val b = ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN)
                        activeCodes[mod] = b.getInt(4)
                        for (s in 0 until 15) {
                            activeParams[mod][s] = b.getFloat(8 + s * 4)
                        }
                    }
                }
            }
        }
        return currentStateJson()
    }

    private fun parseRecords(raw: ByteArray): List<Pair<Int, ByteArray>> {
        val out = mutableListOf<Pair<Int, ByteArray>>()
        var at = 0
        while (at + 4 <= raw.size) {
            val bb = ByteBuffer.wrap(raw, at, 4).order(ByteOrder.LITTLE_ENDIAN)
            val rtype = bb.short.toInt() and 0xFFFF
            val sz = bb.short.toInt() and 0xFFFF
            at += 4
            if (at + sz > raw.size) break
            out.add(rtype to raw.copyOfRange(at, at + sz))
            at += sz
        }
        return out
    }

    private fun exchangeRecords(
        cmd: Int,
        records: List<Pair<Int, ByteArray>>,
        timeoutMs: Long,
        matcher: (List<Pair<Int, ByteArray>>) -> Boolean
    ): List<Pair<Int, ByteArray>>? {
        synchronized(rxLock) {
            asmBuf = null
            rxQueue.clear()
        }
        sendFrames(encodeFrames(cmd, records))
        val deadline = SystemClock.elapsedRealtime() + timeoutMs
        synchronized(rxLock) {
            while (true) {
                val f = rxQueue.removeFirstOrNull()
                if (f != null) {
                    if (f.wasPartial) continue
                    val recs = parseRecords(f.payload)
                    if (matcher(recs)) return recs
                    continue
                }
                val rem = deadline - SystemClock.elapsedRealtime()
                if (rem <= 0) return null
                rxLock.wait(rem)
            }
        }
    }

    private data class MxeReply(val status: Int, val revision: Int, val arg0: Int, val arg1: Int, val payload: ByteArray)

    private fun mxeRequest(
        service: Int,
        op: Int,
        arg0: Int = 0,
        arg1: Int = 0,
        revision: Int = 0,
        payload: ByteArray = ByteArray(0),
        timeoutMs: Long = 260
    ): MxeReply? {
        val nonce = ++mxeNonceSeq
        val full = ByteArray(32 + payload.size)
        val bb = ByteBuffer.wrap(full).order(ByteOrder.LITTLE_ENDIAN)
        bb.putShort(0x584D.toShort())
        bb.put(service.toByte())
        bb.put(op.toByte())
        bb.putInt(0x3145584D)
        bb.putInt(nonce)
        bb.putShort(1)
        bb.putShort(0)
        bb.putInt(revision)
        bb.putInt(arg0)
        bb.putInt(arg1)
        bb.putInt(payload.size)
        if (payload.isNotEmpty()) System.arraycopy(payload, 0, full, 32, payload.size)

        val recs = exchangeRecords(0x11, listOf(0x1009 to full), timeoutMs) { list ->
            list.any { (rt, rv) ->
                if (rt != 0x1009 || rv.size < 32) return@any false
                val b = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN)
                (b.getShort(0).toInt() and 0xFFFF) == 0x584D &&
                    (rv[2].toInt() and 0xFF) == service &&
                    (rv[3].toInt() and 0xFF) == op &&
                    b.getInt(4) == 0x3145584D &&
                    b.getInt(8) == nonce
            }
        } ?: return null
        val rv = recs.firstOrNull { (rt, v) ->
            if (rt != 0x1009 || v.size < 32) return@firstOrNull false
            val b = ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN)
            b.getInt(8) == nonce
        }?.second ?: return null
        val b = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN)
        val status = b.getShort(14).toInt() and 0xFFFF
        val rev = b.getInt(16)
        val rArg0 = b.getInt(20)
        val rArg1 = b.getInt(24)
        val plen = b.getInt(28)
        if (plen < 0 || rv.size < 32 + plen) return null
        return MxeReply(status, rev, rArg0, rArg1, rv.copyOfRange(32, 32 + plen))
    }

    /** GP-Snap (Groove Gurus) 0x200C TLV mod service request. */
    private fun gpSnapRequest(
        op: Int,
        arg: Int = 0,
        payload: ByteArray = ByteArray(0),
        timeoutMs: Long = 320
    ): Pair<Int, ByteArray>? {
        gpSnapSeq = (gpSnapSeq + 1) and 0xFFFF
        if (gpSnapSeq == 0) gpSnapSeq = 1
        val seq = gpSnapSeq
        val body = ByteArray(12 + payload.size)
        val bb = ByteBuffer.wrap(body).order(ByteOrder.LITTLE_ENDIAN)
        bb.putShort(0x4747.toShort()) // "GG"
        bb.put(1) // version
        bb.put(op.toByte())
        bb.putShort(seq.toShort())
        bb.putShort(0) // status
        bb.putInt(arg)
        if (payload.isNotEmpty()) System.arraycopy(payload, 0, body, 12, payload.size)

        val recs = exchangeRecords(0x11, listOf(0x200C to body), timeoutMs) { list ->
            list.any { (rt, rv) ->
                if (rt != 0x200C || rv.size < 12) return@any false
                val b = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN)
                (b.getShort(0).toInt() and 0xFFFF) == 0x4747 &&
                    (rv[3].toInt() and 0xFF) == (op and 0xFF) &&
                    (b.getShort(4).toInt() and 0xFFFF) == seq
            }
        } ?: return null
        val rv = recs.firstOrNull { (rt, v) -> rt == 0x200C && v.size >= 12 }?.second ?: return null
        val b = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN)
        val st = b.getShort(6).toInt() and 0xFFFF
        return st to rv.copyOfRange(12, rv.size)
    }

    private fun asciiTrim(raw: ByteArray, off: Int, len: Int): String {
        val end = minOf(raw.size, off + len)
        if (end <= off) return ""
        val slice = raw.copyOfRange(off, end)
        val z = slice.indexOf(0.toByte())
        val clean = if (z >= 0) slice.copyOfRange(0, z) else slice
        return String(clean, Charsets.US_ASCII).trim()
    }

    /** Reliable multi-attempt mod detection on connect: Goaltoday MX42/MX43, GP Forge GPF1, GP-Snap 0x200C, or Stock. */
    private fun probeModProfileLocked() {
        usbCapabilities = 0
        usbMxeInfo = null
        usbGpForgeActive = false
        usbGpForgeVer = 0
        usbGpForgeDspPermille = -1
        usbGpSnapInfo = null
        usbGpSnapTapTempo = "preset"
        usbGpSnapGuestsByBlock.clear()
        usbGpSnapSceneMode = false
        usbGpSnapActiveScene = null
        usbGpSnapCachedSlot = -1
        usbGpSnapSavedMask = 0
        for (k in 0 until 4) usbGpSnapSceneNames[k] = null
        usbDualChain = null
        usbSceneStatus = null

        // 0. Quick global state (0x1006 -> 0x1007) to capture formatCode (0x0200 = V1.8.x)
        try {
            val gsRecs = exchangeRecords(0x11, listOf(0x1006 to ByteArray(0)), 320) { list ->
                list.any { it.first == 0x1007 && it.second.size >= 4 }
            }
            val g07 = gsRecs?.firstOrNull { it.first == 0x1007 && it.second.size >= 4 }?.second
            if (g07 != null) {
                usbFormatCode = ByteBuffer.wrap(g07, 0, 2).order(ByteOrder.LITTLE_ENDIAN).short.toInt() and 0xFFFF
            }
        } catch (_: Exception) {}

        // 1. Goaltoday MXE1 probe (2 attempts on timeout or BUSY=4)
        for (tMs in longArrayOf(240L, 340L)) {
            val mxe = mxeRequest(0, 0, timeoutMs = tMs)
            if (mxe != null && mxe.status == 0 && mxe.payload.size >= 32) {
                val pb = ByteBuffer.wrap(mxe.payload).order(ByteOrder.LITTLE_ENDIAN)
                val ver = pb.getInt(0)
                val flags = pb.getInt(4)
                val namSlots = pb.getInt(8)
                val fsw = pb.getInt(12)
                val sceneBytes = pb.getInt(16)
                val chunk = pb.getInt(20)
                val families = pb.getInt(24)
                val layoutId = pb.getInt(28)
                if (ver == 1 && layoutId == 0x3149584D) {
                    usbCapabilities = flags
                    usbMaxChunk = if (chunk in 64..512) chunk else 160
                    usbMxeInfo = JSONObject().apply {
                        put("version", ver)
                        put("namSlots", namSlots)
                        put("footswitches", fsw)
                        put("sceneBytes", sceneBytes)
                        put("maxChunk", usbMaxChunk)
                        put("families", families)
                        put("modVersion", inferGoaltodayVersion(flags))
                    }
                    // 1a. GP Forge GPF1 service 0x47 probe (2 attempts on timeout or BUSY=4)
                    for (gMs in longArrayOf(180L, 280L)) {
                        val gpf = mxeRequest(0x47, 0, timeoutMs = gMs)
                        if (gpf != null && gpf.status == 0 && gpf.payload.size >= 20) {
                            val gb = ByteBuffer.wrap(gpf.payload).order(ByteOrder.LITTLE_ENDIAN)
                            if (gb.getInt(0) == 0x31465047) { // "GPF1"
                                usbGpForgeActive = true
                                usbGpForgeVer = gb.getInt(4)
                                usbGpForgeDspPermille = gb.getInt(16)
                            }
                            break
                        } else if (gpf != null && gpf.status != 4) {
                            break
                        }
                        try { Thread.sleep(40) } catch (_: Exception) {}
                    }
                    return
                }
            } else if (mxe != null && mxe.status != 4) {
                break
            }
            try { Thread.sleep(50) } catch (_: Exception) {}
        }

        // 2. GP-Snap (Groove Gurus 0x200C) probe — only if not MXE1 (2 attempts on timeout)
        var gs: Pair<Int, ByteArray>? = null
        for (tMs in longArrayOf(240L, 340L)) {
            gs = gpSnapRequest(0x00, timeoutMs = tMs)
            if (gs != null) break
            try { Thread.sleep(50) } catch (_: Exception) {}
        }
        if (gs != null && gs.first == 0 && gs.second.size >= 28) {
            val p = gs.second
            val pb = ByteBuffer.wrap(p).order(ByteOrder.LITTLE_ENDIAN)
            val features = pb.getInt(16)
            val letter = if (p[8].toInt() in 32..126) p[8].toInt().toChar().toString() else ""
            usbGpSnapInfo = JSONObject().apply {
                put("name", asciiTrim(p, 0, 8).ifEmpty { "GP-Snap" })
                put("letter", letter)
                put("version", "${p[9].toInt() and 0xFF}.${p[10].toInt() and 0xFF}.${p[11].toInt() and 0xFF}")
                put("firmwareTag", asciiTrim(p, 12, 4))
                put("features", features)
                put("scenes", JSONObject().apply {
                    put("used", p[20].toInt() and 0xFF)
                    put("free", p[21].toInt() and 0xFF)
                    put("total", p[22].toInt() and 0xFF)
                })
                put("maxRecord", pb.getShort(24).toInt() and 0xFFFF)
                put("maxFormat", pb.getShort(26).toInt() and 0xFFFF)
            }
            // Read GP-Snap Tap Tempo setting (GPAJ)
            try {
                val sr = gpSnapRequest(0x20, timeoutMs = 200)
                if (sr != null && sr.first == 0 && sr.second.size >= 24) {
                    val sp = sr.second
                    val sz = ByteBuffer.wrap(sp, 0, 2).order(ByteOrder.LITTLE_ENDIAN).short.toInt() and 0xFFFF
                    if (sz >= 20 && sp.size >= 4 + sz &&
                        sp[4] == 'G'.code.toByte() && sp[5] == 'P'.code.toByte() &&
                        sp[6] == 'A'.code.toByte() && sp[7] == 'J'.code.toByte()
                    ) {
                        val storedCrc = ByteBuffer.wrap(sp, 16, 4).order(ByteOrder.LITTLE_ENDIAN).int
                        if (crc32Bytes(sp, 20, 4) == storedCrc) {
                            val idx = sp[20].toInt() and 0xFF
                            usbGpSnapTapTempo = when (idx) { 1 -> "global"; 2 -> "disabled"; else -> "preset" }
                        }
                    }
                }
            } catch (_: Exception) {}

            // Read GP-Snap Guest FX allowed per block (PRE, DST, EQ, MOD, DLY, RVB)
            for (blk in intArrayOf(0, 2, 6, 7, 8, 9)) {
                try {
                    val gr = gpSnapRequest(0x30, arg = blk, timeoutMs = 180)
                    if (gr != null && gr.first == 0 && gr.second.size >= 4) {
                        val gp = gr.second
                        val cnt = gp[0].toInt() and 0xFF
                        val ids = mutableListOf<Int>()
                        for (i in 0 until cnt) {
                            val off = 4 + 8 * i
                            if (off + 8 > gp.size) break
                            ids.add(ByteBuffer.wrap(gp, off, 4).order(ByteOrder.LITTLE_ENDIAN).int)
                        }
                        if (ids.isNotEmpty()) usbGpSnapGuestsByBlock[blk] = ids
                    }
                } catch (_: Exception) {}
            }
        }
    }

    private fun refreshGpSnapSlotLocked(slot: Int) {
        if (usbGpSnapInfo == null) return
        if (usbGpSnapCachedSlot == slot) return
        for (k in 0 until 4) usbGpSnapSceneNames[k] = null
        usbGpSnapSavedMask = 0
        usbGpSnapCachedSlot = slot
        try {
            val out = ByteArrayOutputStream()
            var total = -1
            var offset = 0
            while (true) {
                val arg = (slot and 0xFF) or ((offset and 0xFFFF) shl 16)
                val r = gpSnapRequest(0x11, arg = arg, timeoutMs = 300) ?: return
                if (r.first != 0 || r.second.size < 4) return
                val sz = ByteBuffer.wrap(r.second, 0, 2).order(ByteOrder.LITTLE_ENDIAN).short.toInt() and 0xFFFF
                if (sz == 0) return
                if (total < 0) total = sz
                if (r.second.size <= 4) break
                out.write(r.second, 4, r.second.size - 4)
                offset = out.size()
                if (offset >= total) break
            }
            val raw = out.toByteArray()
            if (raw.size < 16 || raw[0] != 'G'.code.toByte() || raw[1] != 'P'.code.toByte() ||
                raw[2] != 'S'.code.toByte() || raw[3] != 'C'.code.toByte()
            ) return
            val rb = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN)
            val fmt = rb.getShort(4).toInt() and 0xFFFF
            val bodySize = rb.getShort(8).toInt() and 0xFFFF
            val present = raw[10].toInt() and 0xFF
            val storedCrc = rb.getInt(12)
            if (raw.size < 16 + bodySize || crc32Bytes(raw, 16, bodySize) != storedCrc) return
            var o = 16
            if (fmt >= 3 && o < raw.size) {
                val p2f = raw[o++].toInt() and 0xFF
                if ((p2f and 1) != 0) o += 64
            }
            if (fmt >= 2 && o < raw.size) {
                val nres = raw[o++].toInt() and 0xFF
                o += nres * 5
            }
            for (k in 0 until 4) {
                if (((present shr k) and 1) == 0) continue
                if (o + 18 > raw.size) break
                val nm = asciiTrim(raw, o, 16).ifEmpty { "CENA ${'A' + k}" }
                usbGpSnapSceneNames[k] = nm
                usbGpSnapSavedMask = usbGpSnapSavedMask or (1 shl k)
                o += 16
                val flags = raw[o++].toInt() and 0xFF
                val nparams = raw[o++].toInt() and 0xFF
                if ((flags and 1) != 0) o += 2
                if ((flags and 2) != 0) o += 1
                if ((flags and 4) != 0) o += 2
                if ((flags and 8) != 0) {
                    val rc = if (o < raw.size) (raw[o++].toInt() and 0xFF) else 0
                    o += rc * 2
                }
                if ((flags and 16) != 0) o += 1
                if ((flags and 64) != 0) o += 8
                o += nparams * 6
            }
        } catch (_: Exception) {}
    }

    private fun writeGpSnapSettingsLocked(tapTempo: String): JSONObject {
        val idx = when (tapTempo) {
            "preset" -> 0
            "global" -> 1
            "disabled" -> 2
            else -> throw IllegalArgumentException("tapTempo inválido: $tapTempo")
        }
        val body = byteArrayOf(idx.toByte(), 0, 0, 0)
        val rec = ByteArray(20)
        rec[0] = 'G'.code.toByte(); rec[1] = 'P'.code.toByte(); rec[2] = 'A'.code.toByte(); rec[3] = 'J'.code.toByte()
        val rb = ByteBuffer.wrap(rec).order(ByteOrder.LITTLE_ENDIAN)
        rb.putShort(4, 1)
        rb.putShort(6, 0)
        rb.putShort(8, 4)
        rb.putInt(12, crc32Bytes(body))
        System.arraycopy(body, 0, rec, 16, 4)
        val payload = ByteArray(4 + rec.size)
        ByteBuffer.wrap(payload).order(ByteOrder.LITTLE_ENDIAN).putShort(0, rec.size.toShort()).putShort(2, 0)
        System.arraycopy(rec, 0, payload, 4, rec.size)
        val r = gpSnapRequest(0x21, arg = 0, payload = payload, timeoutMs = 800)
            ?: throw IllegalStateException("GP-Snap no respondió al guardar ajustes.")
        if (r.first != 0) throw IllegalStateException("GP-Snap rechazó escribir ajustes (status=${r.first}).")
        usbGpSnapTapTempo = tapTempo
        return JSONObject().put("ok", true).put("gpsnapSettings", JSONObject().put("tapTempo", tapTempo))
    }

    private fun readDualChainLocked(): JSONObject? {
        if ((usbCapabilities and 8) == 0) {
            usbDualChain = null
            return null
        }
        val r = mxeRequest(1, 0, timeoutMs = 240) ?: return usbDualChain
        if (r.status != 0 || r.payload.size != 32) return usbDualChain
        val pb = ByteBuffer.wrap(r.payload).order(ByteOrder.LITTLE_ENDIAN)
        val storedCrc = pb.getInt(28)
        if (crc32Bytes(r.payload, 0, 28) != storedCrc) return usbDualChain
        val enabled = pb.getInt(0) != 0
        val start = pb.getInt(4)
        val split = pb.getInt(8)
        val end = pb.getInt(12)
        val blend = Math.round(pb.getFloat(16).toDouble() * 100.0) / 100.0
        val align = pb.getInt(20)
        val inverted = pb.getInt(24) != 0
        var panA = 0
        var panB = 0
        var panActive = false
        val panSupported = (usbCapabilities and 4096) != 0
        if (enabled && panSupported) {
            val pr = mxeRequest(1, 2, timeoutMs = 180)
            if (pr != null && pr.status == 0 && pr.payload.size == 4 && pr.payload[3].toInt() == 0) {
                val pSlot = pr.payload[0].toInt() and 0xFF
                val pA = pr.payload[1].toInt()
                val pB = pr.payload[2].toInt()
                if (pSlot == activeSlot && kotlin.math.abs(pA) <= 100 && kotlin.math.abs(pB) <= 100) {
                    panA = pA; panB = pB; panActive = true
                }
            }
        }
        val obj = JSONObject().apply {
            put("enabled", enabled)
            put("start", start)
            put("split", split)
            put("end", end)
            put("blend", blend)
            put("align", align)
            put("inverted", inverted)
            put("revision", r.revision)
            put("branchPanSupported", panSupported)
            put("panA", panA)
            put("panB", panB)
            put("panActive", panActive)
        }
        usbDualChain = obj
        return obj
    }

    private fun sceneCooldownLocked(minGapMs: Long = 460L) {
        val wait = (lastSceneCmdAtMs + minGapMs) - SystemClock.elapsedRealtime()
        if (wait > 0) try { Thread.sleep(wait) } catch (_: Exception) {}
    }

    private fun sceneMailboxLocked(slot: Int, volCode: Int, cmd: Int, fast: Boolean = false): Int? {
        if (cmd != 0) sceneCooldownLocked(if (fast && cmd in 3..6) 110L else 460L)
        val v = ByteArray(12)
        v[0] = 10; v[1] = 15
        val magic = 0x53430000 or ((slot and 0xFF) shl 8) or (cmd and 0xFF)
        ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).putInt(4, volCode).putInt(8, magic)
        val recs = exchangeRecords(0x12, listOf(0 to ByteArray(4), 5 to v), 1800) { list ->
            list.any { (t, rv) ->
                t == 5 && rv.size == 12 &&
                    (rv[0].toInt() and 0xFF) == 10 &&
                    (rv[1].toInt() and 0xFF) == 15 &&
                    (rv[9].toInt() and 0xFF) == (slot and 0xFF) &&
                    (rv[11].toInt() and 0xFF) == 0x53 &&
                    ((rv[10].toInt() and 0xFF) == 0x43 || (rv[10].toInt() and 0xFF) == 0x52) &&
                    (rv[8].toInt() and 0xFF) <= 5
            }
        } ?: return null
        if (cmd != 0) lastSceneCmdAtMs = SystemClock.elapsedRealtime()
        val rv = recs.lastOrNull { (t, r) ->
            t == 5 && r.size == 12 && (r[0].toInt() and 0xFF) == 10 && (r[1].toInt() and 0xFF) == 15
        }?.second ?: return null
        val code = rv[8].toInt() and 0xFF
        usbSceneStatus = code
        return code
    }

    private fun readSceneStateLocked() {
        if ((usbCapabilities and 16) != 0) {
            try { sceneMailboxLocked(activeSlot, activeCodes[10], 0) } catch (_: Exception) {}
        } else if (usbGpSnapInfo != null) {
            refreshGpSnapSlotLocked(activeSlot)
        }
    }

    private fun refreshGpForgeDspLocked() {
        if (!usbGpForgeActive) return
        val gpf = mxeRequest(0x47, 0, timeoutMs = 100)
        if (gpf != null && gpf.status == 0 && gpf.payload.size >= 20) {
            val gb = ByteBuffer.wrap(gpf.payload).order(ByteOrder.LITTLE_ENDIAN)
            if (gb.getInt(0) == 0x31465047) {
                usbGpForgeDspPermille = gb.getInt(16)
            }
        }
    }

    private fun refreshUserIrsLocked() {
        var misses = 0
        for (slot in 0 until 20) {
            if (!isConnected) return
            val q = ByteArray(24)
            ByteBuffer.wrap(q).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
            q[2] = 1
            val recs = exchangeRecords(0x11, listOf(0x1009 to q), 110) { list ->
                list.any { (rt, rv) ->
                    rt == 0x1009 && rv.size == 24 &&
                        (ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
                }
            }
            if (recs == null) {
                misses++
                if (misses >= 3) return
                continue
            }
            misses = 0
            val rv = recs.firstOrNull { (rt, v) ->
                rt == 0x1009 && v.size == 24 &&
                    (ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
            }?.second ?: continue
            val stateVal = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(2).toInt() and 0xFFFF
            val rawNm = rv.copyOfRange(8, 24)
            val z = rawNm.indexOf(0.toByte())
            val nm = String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.ISO_8859_1).trim()
            usbUserIrs[slot] = Triple(slot, stateVal, nm)
        }
    }

    private fun refreshMxeCatalogLocked() {
        if (usbCapabilities == 0 && usbGpSnapInfo == null) {
            probeModProfileLocked()
        }
        val flags = usbCapabilities
        if (flags == 0) return

        if ((flags and 2048) != 0) {
            val cm = mxeRequest(3, 1, timeoutMs = 360)
            if (cm != null && cm.status == 0 && cm.payload.size >= 4 && cm.payload.size % 4 == 0) {
                val cnt = cm.payload.size / 4
                val cb = ByteBuffer.wrap(cm.payload).order(ByteOrder.LITTLE_ENDIAN)
                usbCabMap = IntArray(cnt) { cb.getInt(it * 4) }
            }
        }
        if ((flags and 128) != 0) {
            var misses = 0
            for (s in 0 until 32) {
                if (!isConnected) return
                val r = mxeRequest(3, 0, arg0 = s, timeoutMs = 110)
                if (r == null) {
                    misses++
                    if (misses >= 3) return
                    continue
                }
                misses = 0
                if (r.status == 0 && r.payload.size == 48) {
                    val used = ByteBuffer.wrap(r.payload).order(ByteOrder.LITTLE_ENDIAN).getInt(4) != 0
                    val rawNm = r.payload.copyOfRange(16, 48)
                    val z = rawNm.indexOf(0.toByte())
                    val nm = if (used) String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.US_ASCII).trim() else ""
                    usbNamSlots[s] = Pair(used && nm.isNotEmpty(), nm)
                }
            }
        }
    }

    /** Cooperative incremental metadata refresh that yields ioLock between slots so user knob/preset writes never timeout! */
    private fun refreshAllMetaCooperative(): JSONObject {
        ioLock.lock()
        try {
            if (!isConnected) throw IllegalStateException("GP-200 USB no conectada.")
            if (usbCapabilities == 0 && usbGpSnapInfo == null) {
                try { probeModProfileLocked() } catch (_: Exception) {}
            }
            if ((usbCapabilities and 2048) != 0) {
                try {
                    val cm = mxeRequest(3, 1, timeoutMs = 360)
                    if (cm != null && cm.status == 0 && cm.payload.size >= 4 && cm.payload.size % 4 == 0) {
                        val cnt = cm.payload.size / 4
                        val cb = ByteBuffer.wrap(cm.payload).order(ByteOrder.LITTLE_ENDIAN)
                        usbCabMap = IntArray(cnt) { cb.getInt(it * 4) }
                    }
                } catch (_: Exception) {}
            }
        } finally {
            ioLock.unlock()
        }

        // User IR names (20 slots), pausing whenever interactive user commands are waiting
        var irMisses = 0
        for (slot in 0 until 20) {
            if (!isConnected) break
            while (interactivePending.get() > 0 && isConnected) {
                try { Thread.sleep(30) } catch (_: Exception) { break }
            }
            if (!isConnected) break
            ioLock.lock()
            try {
                if (!isConnected) break
                val q = ByteArray(24)
                ByteBuffer.wrap(q).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
                q[2] = 1
                val recs = exchangeRecords(0x11, listOf(0x1009 to q), 110) { list ->
                    list.any { (rt, rv) ->
                        rt == 0x1009 && rv.size == 24 &&
                            (ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
                    }
                }
                if (recs == null) {
                    irMisses++
                } else {
                    irMisses = 0
                    val rv = recs.firstOrNull { (rt, v) ->
                        rt == 0x1009 && v.size == 24 &&
                            (ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
                    }?.second
                    if (rv != null) {
                        val stateVal = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(2).toInt() and 0xFFFF
                        val rawNm = rv.copyOfRange(8, 24)
                        val z = rawNm.indexOf(0.toByte())
                        val nm = String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.ISO_8859_1).trim()
                        usbUserIrs[slot] = Triple(slot, stateVal, nm)
                    }
                }
            } catch (_: Exception) {
                irMisses++
            } finally {
                ioLock.unlock()
            }
            if (irMisses >= 3) break
            Thread.yield()
        }

        // NAM names (32 slots, only if firmware supports NamNames bit 128), pausing whenever user commands wait
        if ((usbCapabilities and 128) != 0) {
            var namMisses = 0
            for (s in 0 until 32) {
                if (!isConnected) break
                while (interactivePending.get() > 0 && isConnected) {
                    try { Thread.sleep(30) } catch (_: Exception) { break }
                }
                if (!isConnected) break
                ioLock.lock()
                try {
                    if (!isConnected) break
                    val r = mxeRequest(3, 0, arg0 = s, timeoutMs = 110)
                    if (r == null) {
                        namMisses++
                    } else {
                        namMisses = 0
                        if (r.status == 0 && r.payload.size == 48) {
                            val used = ByteBuffer.wrap(r.payload).order(ByteOrder.LITTLE_ENDIAN).getInt(4) != 0
                            val rawNm = r.payload.copyOfRange(16, 48)
                            val z = rawNm.indexOf(0.toByte())
                            val nm = if (used) String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.US_ASCII).trim() else ""
                            usbNamSlots[s] = Pair(used && nm.isNotEmpty(), nm)
                        }
                    }
                } catch (_: Exception) {
                    namMisses++
                } finally {
                    ioLock.unlock()
                }
                if (namMisses >= 3) break
                Thread.yield()
            }
        }

        ioLock.lock()
        try {
            if (!isConnected) throw IllegalStateException("GP-200 USB no conectada.")
            return currentStateJson()
        } finally {
            ioLock.unlock()
        }
    }

    private fun userIrsJson(): JSONObject {
        val arr = JSONArray()
        for (i in 0 until 20) {
            val (slot, stateVal, nm) = usbUserIrs[i]
            val used = stateVal == 0 && nm.isNotEmpty()
            arr.put(JSONObject().apply {
                put("slot", slot)
                put("label", "IR %02d".format(slot + 1))
                put("name", if (used) nm else "User IR")
                put("used", used)
                put("state", stateVal)
            })
        }
        return JSONObject().put("slots", arr)
    }

    private fun namSlotsJson(): JSONObject {
        val arr = JSONArray()
        for (s in 0 until 32) {
            val (used, nm) = usbNamSlots[s]
            arr.put(JSONObject().apply {
                put("index", s)
                put("slotLabel", "NAM %02d".format(s + 1))
                put("name", nm)
                put("used", used)
                put("canLoad", true)
            })
        }
        return JSONObject().put("slots", arr)
    }

    private fun slotLabel(s: Int): String {
        val bank = (s / 4) + 1
        val letter = ('A'.code + (s % 4)).toChar()
        return "%02d-%c".format(bank, letter)
    }

    private fun buildScenesJson(): JSONObject {
        if ((usbCapabilities and 16) != 0) {
            val st = usbSceneStatus ?: 4
            return JSONObject().apply {
                put("supported", true)
                put("baseSupported", (usbCapabilities and 64) != 0)
                put("backend", "mx42")
                put("status", st)
                put("enabled", st != 4)
                put("activeScene", when {
                    st == 5 -> "BASE"
                    st in 0..3 -> st
                    else -> JSONObject.NULL
                })
                put("hasScenes", st != 4)
                put("hasBase", st != 4)
            }
        }
        if (usbGpSnapInfo != null) {
            val namesArr = JSONArray()
            for (k in 0 until 4) {
                val nm = usbGpSnapSceneNames[k]
                if (nm != null) namesArr.put(nm) else namesArr.put(JSONObject.NULL)
            }
            val act: Any = when {
                usbGpSnapActiveScene != null -> usbGpSnapActiveScene!!
                usbGpSnapSceneMode -> "BASE"
                else -> JSONObject.NULL
            }
            return JSONObject().apply {
                put("supported", true)
                put("backend", "gpsnap")
                put("enabled", usbGpSnapSceneMode)
                put("activeScene", act)
                put("sceneNames", namesArr)
                put("savedMask", usbGpSnapSavedMask)
                put("tapTempo", usbGpSnapTapTempo)
            }
        }
        return JSONObject().apply {
            put("supported", false)
            put("enabled", false)
            put("activeScene", JSONObject.NULL)
        }
    }

    private fun computePollSigLocked(): String = buildString {
        append(activeSlot).append(':').append(activeVol).append(':').append(activeTempo).append(':')
        var pHash = 17
        for (m in 0 until 11) {
            append(if (activeEnabled[m]) '1' else '0')
            append(activeCodes[m]).append(',')
            val ps = activeParams[m]
            for (s in 0 until 15) {
                pHash = pHash * 31 + Math.round(ps[s] * 10f)
            }
        }
        append(pHash).append(':').append(usbSceneStatus ?: usbGpSnapActiveScene ?: "none")
    }

    private fun refreshPollSigLocked() {
        lastPollSig = computePollSigLocked()
    }

    fun currentStateJson(includeCatalog: Boolean = true): JSONObject {
        val chainArr = JSONArray()
        for (i in 0 until 11) chainArr.put(activeChainRaw[4 + i].toInt() and 0xFF)
        val effectsArr = JSONArray()
        for (m in 0 until 11) {
            val code = activeCodes[m]
            val pArr = JSONArray()
            for (s in 0 until 15) pArr.put(activeParams[m][s].toDouble())
            effectsArr.put(JSONObject().apply {
                put("module", m)
                put("enabled", activeEnabled[m])
                put("code", code.toLong() and 0xFFFFFFFFL)
                put("parameters", pArr)
            })
        }
        val prof = fwProfileName()
        return JSONObject().apply {
            put("connected", isConnected)
            put("usbDirect", true)
            put("usbEngine", connectedEngine)
            put("deviceName", connectedName)
            put("capabilitiesMask", usbCapabilities)
            put("capabilities", JSONArray(capNamesList(usbCapabilities)))
            put("fwProfile", prof)
            put("fwModVersion", fwModVersion())
            put("formatCode", usbFormatCode)
            put("identityHex", usbIdentityHex)
            if (usbMxeInfo != null) put("mxeInfo", usbMxeInfo)
            put("firmwareMode", fwModeLabel())
            put("isCustomFirmware", usbCapabilities != 0 || usbGpSnapInfo != null)
            put("activeModProfile", if (usbGpForgeActive) "gpforge" else "")
            if (usbGpForgeActive) {
                put("gpforge", JSONObject().apply {
                    put("version", usbGpForgeVer)
                    put("dspPermille", usbGpForgeDspPermille)
                })
                if (usbGpForgeDspPermille >= 0) {
                    val pct = Math.round(maxOf(0.0, minOf(100.0, usbGpForgeDspPermille / 10.0)) * 10.0) / 10.0
                    put("dsp", JSONObject().apply {
                        put("estimatedPct", pct)
                        put("activePct", pct)
                        put("headroomPct", Math.round((100.0 - pct) * 10.0) / 10.0)
                        put("hwRealDsp", true)
                        put("badge", "GPF REAL")
                    })
                }
            }
            if (usbGpSnapInfo != null) {
                put("gpsnap", usbGpSnapInfo)
                put("gpsnapSettings", JSONObject().put("tapTempo", usbGpSnapTapTempo))
                if (includeCatalog) {
                    val guestsObj = JSONObject()
                    for ((blk, ids) in usbGpSnapGuestsByBlock) {
                        val a = JSONArray()
                        ids.forEach { a.put(it.toLong() and 0xFFFFFFFFL) }
                        guestsObj.put(blk.toString(), a)
                    }
                    put("gpsnapGuestsByBlock", guestsObj)
                }
            }
            if (usbDualChain != null) {
                put("dualChain", usbDualChain)
            }
            if (includeCatalog) {
                val irArr = JSONArray()
                var irCount = 0
                for (i in 0 until 20) {
                    val (slot, stateVal, nm) = usbUserIrs[i]
                    val used = stateVal == 0 && nm.isNotEmpty()
                    if (used) irCount++
                    irArr.put(JSONObject().apply {
                        put("slot", slot); put("state", stateVal); put("name", nm); put("used", used)
                    })
                }
                val namArr = JSONArray()
                var namCount = 0
                for (s in 0 until 32) {
                    val (used, nm) = usbNamSlots[s]
                    if (used) namCount++
                    namArr.put(JSONObject().apply {
                        put("index", s); put("name", nm); put("used", used)
                    })
                }
                val cabMapArr = JSONArray()
                usbCabMap?.forEach { cabMapArr.put(it.toLong() and 0xFFFFFFFFL) }
                put("namCount", namCount)
                put("irCount", irCount)
                put("usbUserIrs", irArr)
                put("usbNamSlots", namArr)
                if (cabMapArr.length() > 0) put("usbCabMap", cabMapArr)
            }
            put("preset", JSONObject().apply {
                put("index", activeSlot)
                put("position", slotLabel(activeSlot))
                put("name", activeName)
                put("tempo", activeTempo)
                put("volume", activeVol)
                put("chain", chainArr)
                put("effects", effectsArr)
            })
            put("scenes", buildScenesJson())
        }
    }

    private data class GlobalDef(
        val selector: Int,
        val offset: Int,
        val name: String,
        val group: String,
        val min: Int,
        val max: Int,
        val choices: List<String>?
    )

    private data class EqDef(
        val selector: Int,
        val name: String,
        val min: Float,
        val max: Float,
        val defVal: Float,
        val unit: String
    )

    private val stdActions = listOf(
        "None", "CTRL 1", "CTRL 2", "CTRL 3", "CTRL 4",
        "Looper", "Drum", "Tuner", "TAP",
        "Bank +", "Bank −", "Patch +", "Patch −",
        "Patch A", "Patch B", "Patch C", "Patch D", "Bank",
        "Drum Patch +", "Drum Patch −", "EXP1 A/B", "MIDI", "Bypass",
        "CTRL 5", "CTRL 6", "CTRL 7", "CTRL 8"
    )
    private val midiInCh = listOf("Omni") + (1..16).map { it.toString() }
    private val midiOutCh = listOf("OFF", "Omni") + (1..16).map { it.toString() }
    private val globalDefs = listOf(
        GlobalDef(2, 8, "Modo de Entrada", "io", 0, 2, listOf("A.GT", "E.GT", "Line")),
        GlobalDef(1, 6, "Nivel de Entrada (dB)", "io", -20, 20, null),
        GlobalDef(3, 10, "No CAB L", "io", 0, 1, listOf("OFF", "ON")),
        GlobalDef(4, 12, "No CAB R", "io", 0, 1, listOf("OFF", "ON")),
        GlobalDef(36, 70, "Auto CAB Match", "io", 0, 1, listOf("OFF", "ON")),
        GlobalDef(40, 57, "Pantalla Principal", "io", 0, 2, listOf("Footswitch", "Patch", "Signal Chain")),
        GlobalDef(5, 14, "USB Rec Level (dB)", "usb", -20, 20, null),
        GlobalDef(6, 16, "USB Rec Mode L", "usb", 0, 1, listOf("Dry", "Wet")),
        GlobalDef(7, 18, "USB Rec Mode R", "usb", 0, 1, listOf("Dry", "Wet")),
        GlobalDef(8, 20, "AUX to USB", "usb", 0, 1, listOf("OFF", "ON")),
        GlobalDef(9, 22, "USB Monitor (dB)", "usb", -20, 20, null),
        GlobalDef(12, 45, "Puerto EXP2 / FS Externo", "ext", 0, 2, listOf("Pedal EXP2", "Footswitch Simple", "Footswitch Doble")),
        GlobalDef(31, 60, "EXT FS1 (Tap)", "ext", 0, 26, stdActions),
        GlobalDef(33, 64, "EXT FS2 (Tap)", "ext", 0, 26, stdActions),
        GlobalDef(24, 48, "Plantilla Footswitch", "fs", 0, 2, listOf("Patch Mode", "Stomp Mode", "User Mode")),
        GlobalDef(35, 68, "Modo Footswitch", "fs", 0, 1, listOf("Wait", "Initial")),
        GlobalDef(30, 58, "Global EQ", "eq", 0, 1, listOf("OFF", "ON")),
        GlobalDef(14, 28, "MIDI In Source", "midi", 0, 2, listOf("DIN Only", "USB Only", "Mixed")),
        GlobalDef(15, 30, "Canal Entrada DIN", "midi", 0, 16, midiInCh),
        GlobalDef(16, 32, "Canal Entrada USB", "midi", 0, 16, midiInCh),
        GlobalDef(17, 34, "Canal Salida DIN", "midi", -1, 16, midiOutCh),
        GlobalDef(18, 36, "Canal Salida USB", "midi", -1, 16, midiOutCh),
        GlobalDef(19, 38, "Fuente de Clock MIDI", "midi", 0, 4, listOf("Internal", "DIN Only", "USB Only", "External", "Mixed")),
        GlobalDef(20, 40, "Clock Out DIN", "midi", 0, 1, listOf("OFF", "ON")),
        GlobalDef(21, 42, "Clock Out USB", "midi", 0, 1, listOf("OFF", "ON"))
    )
    private val eqDefs = listOf(
        EqDef(1, "Low Cut", 19f, 20000f, 19f, "Hz"),
        EqDef(8, "Banda 1 · Freq", 20f, 20000f, 100f, "Hz"),
        EqDef(10, "Banda 1 · Gain", -20f, 20f, 0f, "dB"),
        EqDef(9, "Banda 1 · Q", 0.1f, 10f, 0.7f, "Q"),
        EqDef(12, "Banda 2 · Freq", 20f, 20000f, 500f, "Hz"),
        EqDef(14, "Banda 2 · Gain", -20f, 20f, 0f, "dB"),
        EqDef(13, "Banda 2 · Q", 0.1f, 10f, 0.7f, "Q"),
        EqDef(16, "Banda 3 · Freq", 20f, 20000f, 1000f, "Hz"),
        EqDef(18, "Banda 3 · Gain", -20f, 20f, 0f, "dB"),
        EqDef(17, "Banda 3 · Q", 0.1f, 10f, 0.7f, "Q"),
        EqDef(20, "Banda 4 · Freq", 20f, 20000f, 5000f, "Hz"),
        EqDef(22, "Banda 4 · Gain", -20f, 20f, 0f, "dB"),
        EqDef(21, "Banda 4 · Q", 0.1f, 10f, 0.7f, "Q"),
        EqDef(28, "High Cut", 20f, 20001f, 20001f, "Hz"),
        EqDef(30, "Master Volume", 0f, 100f, 100f, "%")
    )
    private val drumPatternsList = listOf(
        "Classic Rock 1","Classic Rock 2","Classic Rock 3","Classic Rock 4","Classic Rock 5","Classic Rock 6",
        "Hard Rock 1","Hard Rock 2","Hard Rock 3","Post Rock 1","Post Rock 2","Post Rock 3",
        "Garage Rock","Prog Rock","Surf Rock","Punk 1","Punk 2","Punk 3","Punk 4","Post Punk 1","Post Punk 2",
        "Heavy Metal 1","Heavy Metal 2","Nu-Metal 1","Nu-Metal 2","Hardcore","EMO","Grunge","New Wave","Rock 5/4",
        "Funk 1","Funk 2","Funk 3","Funk 4","Jazz Funk 1","Jazz Funk 2","Jazz Funk 3",
        "Blues 1","Blues 2","Blues 3","Blues 4","Swing","Shuffle","Shuffle 3/4","Bluegrass","Country","Country Folk",
        "Pop 1","Pop 2","Pop 3","Hip Hop 1","Hip Hop 2","Hip Hop 3","Hip Hop Rock","Pub",
        "Jazz 1","Jazz 2","Jazz 3","Jazz 4","Bossanova 1","Bossanova 2","Fusion",
        "Electro 1","Electro 2","Techno","TripHop","Electronic Pop","Break Beat","Drum&Bass",
        "Latin 1","Latin 2","Latin 3","Latin Pop 1","Latin Pop 2","Samba","Tango","Beguine",
        "Ska","Polka","Waltz","Reggae 1","Reggae 2","Mazuke","Musette","March 1","March 2","March 3",
        "New Age 1","New Age 2","World","1/4","2/4","3/4","4/4","5/4","6/4","7/4","6/8","7/8","9/8"
    )
    private val usbMidiCcTable = listOf(
        Triple(7, "0-100", "Patch Volume"), Triple(11, "0-100", "EXP 1"), Triple(13, "0-127", "EXP1 A/B"),
        Triple(22, "0-127", "Bank −"), Triple(23, "0-127", "Bank +"), Triple(24, "0-127", "Patch −"), Triple(25, "0-127", "Patch +"),
        Triple(48, "0-127", "PRE ON/OFF"), Triple(49, "0-127", "DST ON/OFF"), Triple(50, "0-127", "AMP ON/OFF"),
        Triple(51, "0-127", "NR ON/OFF"), Triple(52, "0-127", "CAB ON/OFF"), Triple(53, "0-127", "EQ ON/OFF"),
        Triple(54, "0-127", "MOD ON/OFF"), Triple(55, "0-127", "DLY ON/OFF"), Triple(56, "0-127", "RVB ON/OFF"),
        Triple(57, "0-127", "WAH ON/OFF"), Triple(58, "0-127", "Tuner ON/OFF"), Triple(59, "0-127", "Looper ON/OFF"),
        Triple(60, "0-127", "Looper Rec"), Triple(61, "0-127", "Looper Auto-Rec"), Triple(62, "0-127", "Looper Play/Stop"),
        Triple(63, "0-127", "Looper Half/Full Speed"), Triple(64, "0-127", "Looper Reverse"), Triple(65, "0-127", "Looper Delete"),
        Triple(66, "0-100", "Looper Rec Vol"), Triple(67, "0-100", "Looper Play Vol"), Triple(68, "0-127", "Looper Pre/Post"),
        Triple(69, "0-127", "CTRL 1"), Triple(70, "0-127", "CTRL 2"), Triple(71, "0-127", "CTRL 3"), Triple(72, "0-127", "CTRL 4"),
        Triple(75, "0-127", "Tap Tempo"), Triple(76, "0-127", "CTRL 5"), Triple(77, "0-127", "CTRL 6"),
        Triple(78, "0-127", "CTRL 7"), Triple(79, "0-127", "CTRL 8"),
        Triple(92, "0-100", "Drum Menu ON/OFF"), Triple(93, "0-127", "Drum Play/Stop"), Triple(94, "0-99", "Drum Pattern"), Triple(95, "0-100", "Drum Volume")
    )

    private fun readSettingsLocked(): JSONObject {
        val recs = exchangeRecords(0x11, listOf(0x1006 to ByteArray(0)), 2200) { list ->
            list.any { it.first == 0x1007 && it.second.size == 72 } &&
                list.any { it.first == 0x1004 && it.second.size == 124 }
        } ?: throw IllegalStateException("La GP-200 no respondió al leer la configuración global por USB.")

        val g72 = recs.first { it.first == 0x1007 && it.second.size == 72 }.second
        val eq124 = recs.first { it.first == 0x1004 && it.second.size == 124 }.second
        val gbb = ByteBuffer.wrap(g72).order(ByteOrder.LITTLE_ENDIAN)
        val ebb = ByteBuffer.wrap(eq124).order(ByteOrder.LITTLE_ENDIAN)

        val globalsArr = JSONArray()
        val globalsMap = JSONObject()
        for (gd in globalDefs) {
            val v = if (gd.selector == 12 || gd.selector == 40) (g72[gd.offset].toInt() and 0xFF) else gbb.getShort(gd.offset).toInt()
            globalsMap.put(gd.selector.toString(), v)
            globalsArr.put(JSONObject().apply {
                put("selector", gd.selector)
                put("name", gd.name)
                put("group", gd.group)
                put("min", gd.min)
                put("max", gd.max)
                if (gd.choices != null) put("choices", JSONArray(gd.choices)) else put("choices", JSONObject.NULL)
                put("value", v)
            })
        }

        val eqArr = JSONArray()
        val eqMap = JSONObject()
        for (ed in eqDefs) {
            val fv = Math.round(ebb.getFloat(ed.selector * 4).toDouble() * 1000.0) / 1000.0
            eqMap.put(ed.selector.toString(), fv)
            eqArr.put(JSONObject().apply {
                put("selector", ed.selector)
                put("name", ed.name)
                put("min", ed.min.toDouble())
                put("max", ed.max.toDouble())
                put("default", ed.defVal.toDouble())
                put("unit", ed.unit)
                put("value", fv)
            })
        }

        val fsRecs = recs.filter { it.first == 0x100E && it.second.size >= 40 }
        val tplArr = JSONArray()
        for (idx in 0 until minOf(3, fsRecs.size)) {
            val a = JSONArray()
            for (k in 20 until 40) a.put(fsRecs[idx].second[k].toInt() and 0xFF)
            tplArr.put(a)
        }

        val drumRec = recs.firstOrNull { it.first == 0x1002 && it.second.size >= 6 }?.second
        val playRec = recs.firstOrNull { it.first == 0x1000 && it.second.size >= 2 }?.second
        val drumObj = JSONObject().apply {
            if (drumRec != null) {
                val dbb = ByteBuffer.wrap(drumRec).order(ByteOrder.LITTLE_ENDIAN)
                put("pattern", dbb.getShort(0).toInt() and 0xFFFF)
                put("tempo", dbb.getShort(2).toInt() and 0xFFFF)
                put("volume", dbb.getShort(4).toInt() and 0xFFFF)
            } else {
                put("pattern", 0); put("tempo", 120); put("volume", 50)
            }
            put("playing", playRec != null && (playRec[0].toInt() and 0xFF) != 0)
        }

        val ccArr = JSONArray()
        for ((c, r, m) in usbMidiCcTable) {
            ccArr.put(JSONObject().put("Controller", c).put("Range", r).put("Meaning", m))
        }

        return JSONObject().apply {
            put("globals", globalsArr)
            put("globalsMap", globalsMap)
            put("eq", eqArr)
            put("eqMap", eqMap)
            put("footswitchTemplates", tplArr)
            val fsRawMode = globalsMap.optInt("24", 0).coerceIn(0, 2)
            val scenesActiveNow = ((usbCapabilities and 16) != 0 && (usbSceneStatus ?: 4) != 4) || usbGpSnapSceneMode
            put("activeFootswitchMode", if (scenesActiveNow) 3 else fsRawMode)
            put("standardActions", JSONArray(stdActions))
            put("sceneActions", JSONArray(stdActions + listOf("Scene A", "Scene B", "Scene C", "Scene D", "Capture")))
            put("comboNames", JSONArray(listOf("FS1 + FS5", "FS5 + FS6", "FS6 + FS7", "FS7 + FS8")))
            put("drum", drumObj)
            put("drumPatterns", JSONArray(drumPatternsList))
            put("scenesSupported", ((usbCapabilities and 16) != 0) || usbGpSnapInfo != null)
            put("midiCcList", ccArr)
            put("system", JSONObject().apply {
                put("devPath", "USB-C OTG ($connectedEngine)")
                put("fwProfile", fwProfileName())
                put("fwModVersion", fwModVersion())
                put("formatCode", usbFormatCode)
                put("identityHex", usbIdentityHex)
                if (usbMxeInfo != null) put("mxeInfo", usbMxeInfo)
                put("firmwareMode", fwModeLabel())
                put("capsMask", usbCapabilities)
                put("capabilities", JSONArray(capNamesList(usbCapabilities)))
                if (usbGpSnapInfo != null) {
                    put("gpsnap", usbGpSnapInfo)
                    put("gpsnapSettings", JSONObject().put("tapTempo", usbGpSnapTapTempo))
                }
                put("autoCabMatch", globalsMap.optInt("36", 0) != 0)
            })
        }
    }

    private fun readFullStateLocked(useCachedInitial: Boolean = false): JSONObject {
        val raw = if (useCachedInitial && initialPresetRaw != null) {
            val r = initialPresetRaw!!
            initialPresetRaw = null
            r
        } else {
            readActivePresetRaw()
        }
        parseAndBuildState(raw)
        try { readDualChainLocked() } catch (_: Exception) {}
        try { readSceneStateLocked() } catch (_: Exception) {}
        try { refreshGpForgeDspLocked() } catch (_: Exception) {}
        return currentStateJson()
    }

    private fun handleSceneActionLocked(body: JSONObject): JSONObject {
        val action = body.optString("action", "")
        val sceneIdx = body.optInt("scene", -1)
        val fast = body.optBoolean("fast", false)

        // 1. GP-Snap (Groove Gurus) scene actions via MIDI CC 80..84 (CC 84 = toggle with val 127)
        if (usbGpSnapInfo != null && (usbCapabilities and 16) == 0) {
            when (action) {
                "off" -> {
                    if (usbGpSnapSceneMode) {
                        sendMidiCcRaw(84, 127)
                    }
                    usbGpSnapSceneMode = false
                    usbGpSnapActiveScene = null
                }
                "on" -> {
                    if (!usbGpSnapSceneMode) {
                        sendMidiCcRaw(84, 127)
                    }
                    usbGpSnapSceneMode = true
                    usbGpSnapActiveScene = null
                }
                "base" -> {
                    if (usbGpSnapSceneMode) {
                        sendMidiCcRaw(84, 127)
                        Thread.sleep(60)
                    }
                    sendMidiCcRaw(84, 127)
                    usbGpSnapSceneMode = true
                    usbGpSnapActiveScene = null
                }
                "recall" -> {
                    if (sceneIdx !in 0..3) throw IllegalArgumentException("Escena inválida (0..3).")
                    if (!usbGpSnapSceneMode) {
                        sendMidiCcRaw(84, 127)
                        Thread.sleep(50)
                    }
                    sendMidiCcRaw(80 + sceneIdx, 127)
                    usbGpSnapSceneMode = true
                    usbGpSnapActiveScene = sceneIdx
                }
                else -> throw UnsupportedOperationException("Acción de escena GP-Snap no soportada por USB ($action)")
            }
            Thread.sleep(if (fast) 75L else 140L)
            if (fast) {
                parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 900L))
                refreshPollSigLocked()
                return currentStateJson(includeCatalog = false)
            }
            val st = readFullStateLocked()
            refreshPollSigLocked()
            return st
        }

        // 2. Goaltoday / GP Forge MX42 scene mailbox
        if ((usbCapabilities and 16) == 0) {
            throw UnsupportedOperationException("Este firmware no soporta Escenas por USB.")
        }
        // In fast Gig Mode, reuse cached activeCodes[10] instead of doing a full extra 120ms preset read before switching!
        if (!fast || activeCodes[10] == 0) {
            parseAndBuildState(readActivePresetRaw())
        }
        val volCode = activeCodes[10]
        val settleMs = if (fast) 35L else 90L

        fun ensureEnabled(): Int {
            var cur = sceneMailboxLocked(activeSlot, volCode, 0) ?: 4
            if (cur == 4) {
                cur = sceneMailboxLocked(activeSlot, volCode, 2) ?: 4
                Thread.sleep(settleMs)
                if (cur == 4) throw IllegalStateException("La GP-200 no confirmó activar el Modo Escenas.")
            }
            return cur
        }

        when (action) {
            "off" -> {
                var code = sceneMailboxLocked(activeSlot, volCode, 1)
                Thread.sleep(settleMs)
                if (code != 4) {
                    sceneCooldownLocked(520)
                    code = sceneMailboxLocked(activeSlot, volCode, 1)
                    Thread.sleep(settleMs)
                }
                if (code != 4) throw IllegalStateException("La GP-200 no confirmó apagar Escenas.")
            }
            "on" -> {
                var code = sceneMailboxLocked(activeSlot, volCode, 2)
                Thread.sleep(settleMs)
                if (code == null || code == 4) {
                    sceneCooldownLocked(420)
                    code = sceneMailboxLocked(activeSlot, volCode, 2)
                    Thread.sleep(settleMs)
                }
                if (code == null || code == 4) throw IllegalStateException("La GP-200 no confirmó activar Escenas.")
            }
            "recall" -> {
                if (sceneIdx !in 0..3) throw IllegalArgumentException("Escena inválida (0..3).")
                // In fast Gig Mode, skip the extra pre-check SysEx round-trip if scenes are already active!
                val curSt = usbSceneStatus ?: 4
                if (!fast || curSt == 4) {
                    ensureEnabled()
                }
                var code = sceneMailboxLocked(activeSlot, volCode, 3 + sceneIdx, fast = fast)
                Thread.sleep(settleMs)
                if (code == 4) {
                    ensureEnabled()
                    code = sceneMailboxLocked(activeSlot, volCode, 3 + sceneIdx, fast = fast)
                    Thread.sleep(settleMs)
                }
                if (code != sceneIdx) {
                    sceneCooldownLocked(380)
                    code = sceneMailboxLocked(activeSlot, volCode, 3 + sceneIdx, fast = false)
                    Thread.sleep(settleMs)
                }
                if (code != sceneIdx) throw IllegalStateException("La GP-200 no confirmó el cambio a Escena ${'A' + sceneIdx}.")
            }
            "capture" -> {
                if (sceneIdx !in 0..3) throw IllegalArgumentException("Escena inválida (0..3).")
                ensureEnabled()
                val code = sceneMailboxLocked(activeSlot, volCode, 7 + sceneIdx)
                Thread.sleep(100)
                if (code != sceneIdx) throw IllegalStateException("La GP-200 no confirmó la captura en Escena ${'A' + sceneIdx}.")
            }
            "base" -> {
                if ((usbCapabilities and 64) == 0) throw UnsupportedOperationException("Recall BASE no soportado por este firmware.")
                val curSt = usbSceneStatus ?: 4
                val cur = if (fast && curSt != 4 && curSt != 5) curSt else ensureEnabled()
                if (cur != 5) {
                    // Retry MXE1 (2,0)+(2,5) with progressive backoff because MX42 returns status=4 (BUSY) right after scene recall
                    var okBase = false
                    for (waitMs in longArrayOf(if (fast) 220L else 460L, 360L, 500L)) {
                        sceneCooldownLocked(waitMs)
                        val r0 = mxeRequest(2, 0, timeoutMs = 500)
                        if (r0 == null || r0.status == 4) {
                            Thread.sleep(160)
                            continue
                        }
                        if (r0.status != 0) break
                        val r1 = mxeRequest(2, 5, revision = r0.revision, timeoutMs = 650)
                        if (r1 != null && r1.status == 0) {
                            okBase = true
                            break
                        }
                        if (r1 != null && r1.status == 6) break
                        Thread.sleep(180)
                    }
                    if (!okBase) {
                        // Guaranteed fallback: toggle scenes OFF -> ON so hardware reloads preset BASE cleanly!
                        sceneCooldownLocked(520)
                        sceneMailboxLocked(activeSlot, volCode, 1)
                        Thread.sleep(90)
                        sceneCooldownLocked(520)
                        val backCode = sceneMailboxLocked(activeSlot, volCode, 2)
                        Thread.sleep(90)
                        usbSceneStatus = if (backCode != null && backCode != 4) backCode else 5
                    } else {
                        lastSceneCmdAtMs = SystemClock.elapsedRealtime()
                        Thread.sleep(settleMs)
                        if (fast) {
                            usbSceneStatus = 5
                        } else {
                            val mb = sceneMailboxLocked(activeSlot, volCode, 0)
                            usbSceneStatus = if (mb != null && mb != 4) mb else 5
                        }
                    }
                }
            }
            else -> throw IllegalArgumentException("Acción de escena desconocida: $action")
        }
        if (fast) {
            // Only read active preset blocks/bypass (skips redundant Dual Chain, Scene re-check & DSP reads!)
            parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 900L))
            refreshPollSigLocked()
            return currentStateJson(includeCatalog = false)
        }
        val st = readFullStateLocked()
        refreshPollSigLocked()
        return st
    }

    private fun writeDualChainLocked(
        enabled: Boolean,
        start: Int,
        split: Int,
        end: Int,
        blend: Float,
        align: Int,
        inverted: Boolean
    ) {
        if ((usbCapabilities and 8) == 0) throw UnsupportedOperationException("Este firmware no soporta Dual Chain por USB.")
        val cur = readDualChainLocked() ?: throw IllegalStateException("No se pudo leer Dual Chain actual.")
        val payload = ByteArray(32)
        val bb = ByteBuffer.wrap(payload).order(ByteOrder.LITTLE_ENDIAN)
        bb.putInt(if (enabled) 1 else 0)
        bb.putInt(start)
        bb.putInt(split)
        bb.putInt(end)
        bb.putFloat(blend)
        bb.putInt(align)
        bb.putInt(if (inverted) 1 else 0)
        bb.putInt(crc32Bytes(payload, 0, 28))

        var r = mxeRequest(1, 1, revision = cur.optInt("revision", 0), payload = payload, timeoutMs = 500)
        if (r != null && r.status == 4) {
            Thread.sleep(70)
            val cur2 = readDualChainLocked()
            if (cur2 != null) {
                r = mxeRequest(1, 1, revision = cur2.optInt("revision", 0), payload = payload, timeoutMs = 500)
            }
        }
        if (r == null || r.status != 0) {
            throw IllegalStateException("Dual Chain rechazado por la GP-200 (status=${r?.status ?: -1}).")
        }
        Thread.sleep(80)
    }

    fun markPresetSelectQueued(): Int = latestPresetSelectSeq.incrementAndGet()

    fun handleApi(path: String, body: JSONObject, preSeq: Int = -1): JSONObject {
        // Fast-path MIDI CC (Tuner CC 58, Looper, Tap, CTRL): 3-byte channel message does not touch
        // SysEx state or queues, so never wait behind slow SysEx polls or metadata scans!
        if (path == "/api/midi/cc") {
            if (!isConnected) throw IllegalStateException("GP-200 USB no conectada.")
            sendMidiCcRaw(body.getInt("cc"), body.getInt("value"), body.optInt("channel", 1) - 1)
            return JSONObject().put("ok", true)
        }
        // Cooperative background metadata fetch yields ioLock between slots so interactive edits never block!
        if (path == "/api/usb/meta") {
            return refreshAllMetaCooperative()
        }
        // Lightweight non-blocking live hardware poll so physical GP-200 footswitches sync to Android over USB-OTG!
        if (path == "/api/backups/restore/status") {
            return getRestoreStatusJson()
        }
        if (path == "/api/backups/restore/cancel") {
            restoreCancel.set(true)
            return getRestoreStatusJson()
        }
        if (path == "/api/backups/restore-zip/start") {
            if (!isConnected) throw IllegalStateException("GP-200 USB no conectada.")
            val b64 = body.optString("contentBase64", "")
            if (b64.isBlank()) throw IllegalArgumentException("Archivo .zip vacío.")
            val raw = Base64.decode(b64, Base64.DEFAULT)
            val wantScenes = body.optBoolean("restoreScenes", true)
            return startRestoreZipBackup(raw, wantScenes)
        }
        if (path == "/api/poll") {
            if (!isConnected) return JSONObject().put("changed", false).put("connected", false)
            if (restoreRunning.get() || interactivePending.get() > 0 || !ioLock.tryLock()) return JSONObject().put("changed", false).put("busy", true)
            try {
                val raw = readActivePresetRaw(maxAttempts = 1, firstTimeoutMs = 450L)
                parseAndBuildState(raw)
                if ((usbCapabilities and 16) != 0 && interactivePending.get() == 0) {
                    try { readSceneStateLocked() } catch (_: Exception) {}
                }
                val sig = computePollSigLocked()
                val changed = lastPollSig.isNotEmpty() && sig != lastPollSig
                lastPollSig = sig
                val res = JSONObject().put("changed", changed)
                if (changed) res.put("state", currentStateJson(includeCatalog = false))
                return res
            } catch (e: Exception) {
                return JSONObject().put("changed", false).put("error", e.message ?: "poll error")
            } finally {
                ioLock.unlock()
            }
        }
        // Coalesce queued /api/preset/select calls BEFORE waiting on ioLock so rapid taps jump directly to the final slot!
        val presetSelectSeq = if (path == "/api/preset/select") {
            if (preSeq > 0) preSeq else latestPresetSelectSeq.incrementAndGet()
        } else -1
        if (presetSelectSeq > 0 && presetSelectSeq != latestPresetSelectSeq.get()) {
            return JSONObject().put("ok", true).put("superseded", true)
        }
        interactivePending.incrementAndGet()
        try {
            ioLock.lock()
            try {
            if (!isConnected) throw IllegalStateException("GP-200 USB no conectada.")
            if (presetSelectSeq > 0 && presetSelectSeq != latestPresetSelectSeq.get()) {
                return JSONObject().put("ok", true).put("superseded", true)
            }
            return when (path) {
                "/api/state" -> {
                    val st = readFullStateLocked(useCachedInitial = true)
                    refreshPollSigLocked()
                    st
                }
                "/api/settings" -> readSettingsLocked()
                "/api/ir/slots" -> {
                    refreshUserIrsLocked()
                    userIrsJson()
                }
                "/api/nam/slots" -> {
                    refreshMxeCatalogLocked()
                    namSlotsJson()
                }
                "/api/preset/select" -> {
                    val slot = body.getInt("slot").coerceIn(0, 255)
                    val fast = body.optBoolean("fast", false)
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(slot.toShort()).array()
                    writeRecords(listOf(0x1008 to v))
                    usbGpSnapActiveScene = null
                    if (!fast && usbGpSnapCachedSlot != slot) usbGpSnapCachedSlot = -1
                    Thread.sleep(if (fast) 28L else 75L)
                    // If another tap arrived during the brief settle window, let that newer call take over immediately!
                    if (presetSelectSeq != latestPresetSelectSeq.get()) {
                        JSONObject().put("ok", true).put("superseded", true)
                    } else if (fast) {
                        parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 900L))
                        // Verify hardware actually landed on the requested slot (heavy NAM/IR presets may take ~40ms more)
                        if (activeSlot != slot && presetSelectSeq == latestPresetSelectSeq.get()) {
                            Thread.sleep(45L)
                            parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 900L))
                        }
                        refreshPollSigLocked()
                        currentStateJson(includeCatalog = false)
                    } else {
                        parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 1200L))
                        if (activeSlot != slot) {
                            Thread.sleep(50L)
                            parseAndBuildState(readActivePresetRaw(maxAttempts = 2, firstTimeoutMs = 1200L))
                        }
                        try { readDualChainLocked() } catch (_: Exception) {}
                        try { readSceneStateLocked() } catch (_: Exception) {}
                        try { refreshGpForgeDspLocked() } catch (_: Exception) {}
                        refreshPollSigLocked()
                        currentStateJson(includeCatalog = false)
                    }
                }
                "/api/effect/bypass" -> {
                    val mod = body.getInt("module").coerceIn(0, 10)
                    val en = body.getBoolean("enabled")
                    val v = byteArrayOf(mod.toByte(), if (en) 1 else 0, 0, 0)
                    writeRecords(listOf(0 to ByteArray(4), 0x15 to v))
                    activeEnabled[mod] = en
                    if (usbGpForgeActive) try { refreshGpForgeDspLocked() } catch (_: Exception) {}
                    refreshPollSigLocked()
                    currentStateJson(includeCatalog = false)
                }
                "/api/effect/param" -> {
                    val mod = body.getInt("module").coerceIn(0, 10)
                    val slot = body.getInt("slot").coerceIn(0, 14)
                    val value = body.getDouble("value").toFloat()
                    val code = if (body.has("code")) body.getLong("code").toInt() else activeCodes[mod]
                    val v = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN)
                        .put(mod.toByte()).put(slot.toByte()).putShort(0).putInt(code).putFloat(value).array()
                    writeRecords(listOf(0 to ByteArray(4), 5 to v))
                    activeParams[mod][slot] = value
                    refreshPollSigLocked()
                    JSONObject().put("ok", true)
                }
                "/api/effect/algorithm" -> {
                    val mod = body.getInt("module").coerceIn(0, 10)
                    val code = body.getLong("code").toInt()
                    // Enforce Goaltoday single-NAM limit: clear any NAM currently loaded on another block first
                    val isNamCode = (code and 0xFFFF0000.toInt()) == 0xEA0B0000.toInt() && (code and 0xFFFF) < 32
                    if (isNamCode) {
                        for (m in 0 until 11) {
                            if (m == mod) continue
                            val oldC = activeCodes[m]
                            if ((oldC and 0xFFFF0000.toInt()) == 0xEA0B0000.toInt() && (oldC and 0xFFFF) < 32) {
                                val clearCode = 0xEA0B0020.toInt() // NAM NONE
                                val cv = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                                    .put(m.toByte()).put(0).putShort(0).putInt(clearCode).array()
                                writeRecords(listOf(0 to ByteArray(4), 0x16 to cv))
                                Thread.sleep(60)
                            }
                        }
                    }
                    val v = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                        .put(mod.toByte()).put(0).putShort(0).putInt(code).array()
                    writeRecords(listOf(0 to ByteArray(4), 0x16 to v))
                    Thread.sleep(120)
                    readFullStateLocked()
                }
                "/api/effect/paste" -> {
                    val mod = body.getInt("module").coerceIn(0, 10)
                    val code = if (body.has("nativeCode") && !body.isNull("nativeCode")) body.getLong("nativeCode").toInt()
                        else if (body.has("code") && !body.isNull("code")) body.getLong("code").toInt()
                        else activeCodes[mod]
                    val en = body.optBoolean("enabled", activeEnabled[mod])
                    val isNamCode = (code and 0xFFFF0000.toInt()) == 0xEA0B0000.toInt() && (code and 0xFFFF) < 32
                    if (isNamCode) {
                        for (m in 0 until 11) {
                            if (m == mod) continue
                            val oldC = activeCodes[m]
                            if ((oldC and 0xFFFF0000.toInt()) == 0xEA0B0000.toInt() && (oldC and 0xFFFF) < 32) {
                                val clearCode = 0xEA0B0020.toInt()
                                val clr = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                                    .put(m.toByte()).put(0).putShort(0).putInt(clearCode).array()
                                writeRecords(listOf(0 to ByteArray(4), 0x16 to clr))
                                activeCodes[m] = clearCode
                                Thread.sleep(50)
                            }
                        }
                    }
                    val cv = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                        .put(mod.toByte()).put(0).putShort(0).putInt(code).array()
                    writeRecords(listOf(0 to ByteArray(4), 0x16 to cv))
                    activeCodes[mod] = code
                    Thread.sleep(45)
                    if (body.has("parameters") && !body.isNull("parameters")) {
                        val arr = body.getJSONArray("parameters")
                        val cnt = minOf(arr.length(), 15)
                        for (s in 0 until cnt) {
                            val fv = arr.optDouble(s, Double.NaN)
                            if (!fv.isNaN() && !fv.isInfinite()) {
                                val pv = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN)
                                    .put(mod.toByte()).put(s.toByte()).putShort(0).putInt(code).putFloat(fv.toFloat()).array()
                                writeRecords(listOf(0 to ByteArray(4), 5 to pv))
                                activeParams[mod][s] = fv.toFloat()
                            }
                        }
                    }
                    val bv = byteArrayOf(mod.toByte(), if (en) 1 else 0, 0, 0)
                    writeRecords(listOf(0 to ByteArray(4), 0x15 to bv))
                    activeEnabled[mod] = en
                    refreshPollSigLocked()
                    currentStateJson(includeCatalog = false)
                }
                "/api/nam/upload" -> {
                    val slot = body.getInt("slot").coerceIn(0, 31)
                    val name = body.optString("name", "NAM_${slot + 1}")
                    val b64 = body.getString("contentBase64")
                    val raw = Base64.decode(b64, Base64.DEFAULT)
                    uploadNamLocked(slot, name, raw)
                }
                "/api/nam/rename" -> {
                    val slot = body.getInt("slot").coerceIn(0, 31)
                    val name = body.optString("name", "NAM_${slot + 1}")
                    renameNamLocked(slot, name)
                }
                "/api/bank/levels" -> {
                    val bank = if (body.has("bank") && !body.isNull("bank")) body.getInt("bank").coerceIn(0, 63) else (activeSlot / 4)
                    getBankLevelsLocked(bank)
                }
                "/api/bank/level" -> {
                    val slot = body.getInt("slot").coerceIn(0, 255)
                    val vol = body.getInt("volume").coerceIn(0, 100)
                    val save = body.optBoolean("save", false)
                    setBankLevelLocked(slot, vol, save)
                }
                "/api/usb/backup-slots" -> {
                    val start = body.optInt("start", (activeSlot / 4) * 4).coerceIn(0, 255)
                    val count = body.optInt("count", 4).coerceIn(1, 256)
                    backupSlotsZipLocked(start, count)
                }
                "/api/preset/export-pack" -> {
                    exportActivePackLocked()
                }
                "/api/scenes/export" -> {
                    exportActiveSceneOnlyLocked()
                }
                "/api/share/bundle" -> {
                    exportShareBundleLocked(body)
                }
                "/api/vault/sync" -> {
                    val start = body.optInt("start", 0).coerceIn(0, 255)
                    val count = body.optInt("count", 256).coerceIn(1, 256)
                    val incSc = body.optBoolean("includeScenes", true)
                    val incNam = body.optBoolean("includeNams", true)
                    syncVaultFromUsbLocked(start, count, incSc, incNam)
                }
                "/api/ir/upload" -> {
                    val slot = body.getInt("slot").coerceIn(0, 19)
                    val name = body.optString("name", "User_IR")
                    val b64 = body.getString("contentBase64")
                    val raw = Base64.decode(b64, Base64.DEFAULT)
                    uploadUserIrLocked(slot, name, raw)
                }
                "/api/ir/rename" -> {
                    val slot = body.getInt("slot").coerceIn(0, 19)
                    val clean = sanitizeAscii16(body.optString("name", "User_IR"), "User_IR")
                    val v = ByteArray(20)
                    ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
                    val nb = clean.toByteArray(Charsets.US_ASCII)
                    System.arraycopy(nb, 0, v, 4, minOf(16, nb.size))
                    writeRecords(listOf(0x100C to v))
                    Thread.sleep(150)
                    refreshUserIrsLocked()
                    JSONObject().put("ok", true).put("slot", slot).put("name", clean).put("irs", userIrsJson().getJSONArray("slots"))
                }
                "/api/ir/clear" -> {
                    val slot = body.getInt("slot").coerceIn(0, 19)
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(23).putShort(slot.toShort()).array()
                    writeRecords(listOf(0x1008 to v))
                    Thread.sleep(200)
                    refreshUserIrsLocked()
                    JSONObject().put("ok", true).put("slot", slot).put("irs", userIrsJson().getJSONArray("slots"))
                }
                "/api/snaptone/slots" -> listSnapTonesLocked()
                "/api/snaptone/upload" -> {
                    val slot = body.getInt("slot").coerceIn(0, 9)
                    val name = body.optString("name", "SnapTone_${slot + 1}")
                    val blob = Base64.decode(body.getString("blobBase64"), Base64.DEFAULT)
                    uploadSnapToneLocked(slot, name, blob)
                }
                "/api/snaptone/rename" -> {
                    val slot = body.getInt("slot").coerceIn(0, 9)
                    val clean = sanitizeAscii16(body.optString("name", "SnapTone_${slot + 1}"), "SnapTone").take(15)
                    val v = ByteArray(20)
                    ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
                    val nb = clean.toByteArray(Charsets.US_ASCII)
                    System.arraycopy(nb, 0, v, 4, minOf(15, nb.size))
                    writeRecords(listOf(0x1015 to v))
                    Thread.sleep(160)
                    JSONObject().put("ok", true).put("slot", slot).put("name", clean).put("slots", listSnapTonesLocked().getJSONArray("slots"))
                }
                "/api/snaptone/clear" -> {
                    val slot = body.getInt("slot").coerceIn(0, 9)
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(41).putShort(slot.toShort()).array()
                    writeRecords(listOf(0x1008 to v))
                    Thread.sleep(220)
                    JSONObject().put("ok", true).put("slot", slot).put("slots", listSnapTonesLocked().getJSONArray("slots"))
                }
                "/api/chain/order" -> {
                    val arr = body.getJSONArray("order")
                    if (arr.length() == 11) {
                        val rec = activeChainRaw.copyOf()
                        for (i in 0 until 11) rec[4 + i] = arr.getInt(i).toByte()
                        writeRecords(listOf(0 to ByteArray(4), 8 to rec))
                        activeChainRaw = rec
                    }
                    currentStateJson()
                }
                "/api/chain/dual" -> {
                    writeDualChainLocked(
                        enabled = body.optBoolean("enabled", false),
                        start = body.optInt("start", 3).coerceIn(0, 11),
                        split = body.optInt("split", 6).coerceIn(0, 11),
                        end = body.optInt("end", 9).coerceIn(0, 11),
                        blend = body.optDouble("blend", 50.0).toFloat(),
                        align = body.optInt("align", 0).coerceIn(-32, 32),
                        inverted = body.optBoolean("inverted", false)
                    )
                    readFullStateLocked()
                }
                "/api/chain/dual-move" -> {
                    val st = body.optInt("start", 3).coerceIn(0, 11)
                    val sp = body.optInt("split", 6).coerceIn(st, 11)
                    val en = body.optInt("end", 9).coerceIn(sp, 11)
                    writeDualChainLocked(
                        enabled = true,
                        start = st,
                        split = sp,
                        end = en,
                        blend = body.optDouble("blend", 50.0).toFloat(),
                        align = body.optInt("align", 0).coerceIn(-32, 32),
                        inverted = body.optBoolean("inverted", false)
                    )
                    val arr = body.optJSONArray("order")
                    if (arr != null && arr.length() == 11) {
                        val rec = activeChainRaw.copyOf()
                        rec[2] = (st and 0x0F).toByte()
                        rec[3] = (en and 0x0F).toByte()
                        for (i in 0 until 11) rec[4 + i] = arr.getInt(i).toByte()
                        writeRecords(listOf(0 to ByteArray(4), 8 to rec))
                        activeChainRaw = rec
                        Thread.sleep(70)
                    }
                    readFullStateLocked()
                }
                "/api/chain/pan" -> {
                    if ((usbCapabilities and 4096) == 0) throw UnsupportedOperationException("Pan A/B requiere Goaltoday v0.8+ o GP Forge.")
                    val branch = body.getInt("branch").coerceIn(0, 1)
                    val value = body.getInt("value").coerceIn(-100, 100)
                    val payload = byteArrayOf((activeSlot and 0xFF).toByte(), branch.toByte(), value.toByte(), 0)
                    val r = mxeRequest(1, 3, payload = payload, timeoutMs = 400)
                    if (r == null || r.status != 0) throw IllegalStateException("Pan A/B rechazado (status=${r?.status ?: -1}).")
                    readDualChainLocked()
                    currentStateJson()
                }
                "/api/scenes/action" -> handleSceneActionLocked(body)
                "/api/gpsnap/settings" -> writeGpSnapSettingsLocked(body.optString("tapTempo", "preset"))
                "/api/preset/general" -> {
                    if (body.has("name")) {
                        val nm = body.getString("name").trim().take(16)
                        val v = ByteArray(20)
                        ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).putShort(0, activeSlot.toShort())
                        val nb = nm.toByteArray(Charsets.US_ASCII)
                        System.arraycopy(nb, 0, v, 4, minOf(16, nb.size))
                        writeRecords(listOf(0 to ByteArray(4), 7 to v))
                        activeName = nm
                    }
                    if (body.has("volume")) {
                        val vol = body.getInt("volume").coerceIn(0, 100)
                        val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(vol.toShort()).array()
                        writeRecords(listOf(0 to ByteArray(4), 6 to v))
                        activeVol = vol
                    }
                    if (body.has("tempo")) {
                        val bpm = body.getInt("tempo").coerceIn(40, 250)
                        val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(1).putShort(bpm.toShort()).array()
                        writeRecords(listOf(0 to ByteArray(4), 6 to v))
                        activeTempo = bpm
                    }
                    refreshPollSigLocked()
                    currentStateJson()
                }
                "/api/preset/save" -> {
                    val slot = body.optInt("slot", activeSlot).coerceIn(0, 255)
                    val nm = body.optString("name", activeName).trim().take(16).ifEmpty { "Preset" }
                    val v = ByteArray(20)
                    ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
                    val nb = nm.toByteArray(Charsets.US_ASCII)
                    System.arraycopy(nb, 0, v, 4, minOf(16, nb.size))
                    writeRecords(listOf(0x2003 to v))
                    Thread.sleep(220)
                    readFullStateLocked()
                }
                "/api/presets/organize" -> {
                    val act = body.optString("action", "swap").lowercase()
                    val src = body.getInt("fromSlot").coerceIn(0, 255)
                    val dst = body.getInt("toSlot").coerceIn(0, 255)
                    if (src == dst) throw IllegalArgumentException("Origen y destino son el mismo preset.")
                    val readSlots: List<Int>
                    val plan: List<Pair<Int, Int>>
                    when (act) {
                        "swap" -> { readSlots = listOf(src, dst); plan = listOf(dst to src, src to dst) }
                        "copy" -> { readSlots = listOf(src, dst); plan = listOf(dst to src) }
                        "move" -> {
                            if (kotlin.math.abs(dst - src) > 32) throw IllegalArgumentException("Máximo 32 presets al desplazar; usá Intercambiar.")
                            if (src < dst) {
                                readSlots = (src..dst).toList()
                                plan = (src until dst).map { it to (it + 1) } + (dst to src)
                            } else {
                                readSlots = (dst..src).toList()
                                plan = listOf(dst to src) + ((dst + 1)..src).map { it to (it - 1) }
                            }
                        }
                        else -> throw IllegalArgumentException("Acción inválida.")
                    }
                    organizeSlotsLocked(plan, readSlots, dst, "preset $act $src→$dst")
                }
                "/api/banks/organize" -> {
                    val act = body.optString("action", "swap").lowercase()
                    val fb = body.getInt("fromBank").coerceIn(1, 64)
                    val tb = body.getInt("toBank").coerceIn(1, 64)
                    if (fb == tb) throw IllegalArgumentException("Origen y destino son el mismo banco.")
                    fun bSlots(b: Int) = List(4) { (b - 1) * 4 + it }
                    val banksToRead: List<Int>
                    val bankPlan: List<Pair<Int, Int>>
                    when (act) {
                        "swap" -> { banksToRead = listOf(fb, tb); bankPlan = listOf(tb to fb, fb to tb) }
                        "copy" -> { banksToRead = listOf(fb, tb); bankPlan = listOf(tb to fb) }
                        "move" -> {
                            if (kotlin.math.abs(tb - fb) > 8) throw IllegalArgumentException("Máximo 8 bancos al desplazar; usá Intercambiar.")
                            if (fb < tb) {
                                banksToRead = (fb..tb).toList()
                                bankPlan = (fb until tb).map { it to (it + 1) } + (tb to fb)
                            } else {
                                banksToRead = (tb..fb).toList()
                                bankPlan = listOf(tb to fb) + ((tb + 1)..fb).map { it to (it - 1) }
                            }
                        }
                        else -> throw IllegalArgumentException("Acción inválida.")
                    }
                    val readSlots = banksToRead.flatMap { bSlots(it) }
                    val slotPlan = bankPlan.flatMap { (db, sb) -> bSlots(db).zip(bSlots(sb)) }
                    organizeSlotsLocked(slotPlan, readSlots, (tb - 1) * 4, "banco $act $fb→$tb")
                }
                "/api/scenes/organize" -> {
                    val act = body.optString("action", "swap").lowercase()
                    val fs = body.getInt("fromScene").coerceIn(0, 3)
                    val ts = body.getInt("toScene").coerceIn(0, 3)
                    if (fs == ts) throw IllegalArgumentException("Elegí dos escenas distintas (A–D).")
                    organizeScenesLocked(act, fs, ts)
                }
                "/api/organizer/undo" -> {
                    undoLastOrganizeLocked()
                }
                "/api/settings/global" -> {
                    val sel = body.getInt("selector")
                    if (sel == 37 || sel == 38) throw IllegalArgumentException("Operación de sistema bloqueada.")
                    val value = body.getInt("value")
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(sel.toShort()).putShort(value.toShort()).array()
                    writeRecords(listOf(0x1008 to v))
                    Thread.sleep(60)
                    readSettingsLocked()
                }
                "/api/settings/auto-cab" -> {
                    val en = if (body.getBoolean("enabled")) 1 else 0
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(36).putShort(en.toShort()).array()
                    writeRecords(listOf(0x1008 to v))
                    Thread.sleep(60)
                    readSettingsLocked()
                }
                "/api/settings/eq" -> {
                    val fast = body.optBoolean("fast", false)
                    val recs = mutableListOf<Pair<Int, ByteArray>>()
                    if (body.has("items")) {
                        val arr = body.getJSONArray("items")
                        for (i in 0 until arr.length()) {
                            val it = arr.getJSONObject(i)
                            val v = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                                .putShort(it.getInt("selector").toShort()).putShort(0).putFloat(it.getDouble("value").toFloat()).array()
                            recs.add(0x1005 to v)
                        }
                    } else {
                        val v = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                            .putShort(body.getInt("selector").toShort()).putShort(0).putFloat(body.getDouble("value").toFloat()).array()
                        recs.add(0x1005 to v)
                    }
                    if (recs.isNotEmpty()) {
                        writeRecords(recs)
                        if (fast) return JSONObject().put("ok", true)
                        Thread.sleep(60)
                    }
                    readSettingsLocked()
                }
                "/api/settings/eq-reset" -> {
                    val flat = eqDefs.filter { it.selector != 30 }.map { ed ->
                        val v = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                            .putShort(ed.selector.toShort()).putShort(0).putFloat(ed.defVal).array()
                        0x1005 to v
                    }
                    writeRecords(flat)
                    Thread.sleep(80)
                    readSettingsLocked()
                }
                "/api/settings/footswitch-mode" -> {
                    val mode = body.getInt("mode").coerceIn(0, 3)
                    if (mode == 3) {
                        if ((usbCapabilities and 16) != 0) {
                            sceneMailboxLocked(activeSlot, activeCodes[10], 2)
                            Thread.sleep(80)
                        } else if (usbGpSnapInfo != null) {
                            sendMidiCcRaw(84, 127)
                            usbGpSnapSceneMode = true
                            Thread.sleep(80)
                        } else {
                            throw UnsupportedOperationException("Este firmware no soporta Modo Escenas.")
                        }
                    } else {
                        if ((usbCapabilities and 16) != 0 && (usbSceneStatus ?: 4) != 4) {
                            try { sceneMailboxLocked(activeSlot, activeCodes[10], 1) } catch (_: Exception) {}
                            Thread.sleep(60)
                        } else if (usbGpSnapInfo != null && usbGpSnapSceneMode) {
                            try { sendMidiCcRaw(84, 0) } catch (_: Exception) {}
                            usbGpSnapSceneMode = false
                            usbGpSnapActiveScene = null
                            Thread.sleep(60)
                        }
                        val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(24).putShort(mode.toShort()).array()
                        writeRecords(listOf(0x1008 to v))
                        Thread.sleep(80)
                    }
                    readSettingsLocked()
                }
                "/api/settings/footswitch" -> {
                    val tpl = body.getInt("template").coerceIn(0, 2)
                    val slot = body.getInt("slot").coerceIn(0, 19)
                    val act = body.getInt("action").coerceIn(0, 26)
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(tpl.toShort()).put(slot.toByte()).put(act.toByte()).array()
                    writeRecords(listOf(0x100F to v))
                    Thread.sleep(60)
                    readSettingsLocked()
                }
                "/api/settings/footswitch-reset" -> {
                    val tpl = body.getInt("template").coerceIn(0, 2)
                    val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(39).put(tpl.toByte()).put(0).array()
                    writeRecords(listOf(0x1008 to v))
                    Thread.sleep(120)
                    readSettingsLocked()
                }
                "/api/settings/drum" -> {
                    if (body.has("pattern") && !body.isNull("pattern")) {
                        val p = body.getInt("pattern").coerceIn(0, 99)
                        writeRecords(listOf(0x1001 to ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(p.toShort()).array()))
                    }
                    if (body.has("volume") && !body.isNull("volume")) {
                        val vol = body.getInt("volume").coerceIn(0, 100)
                        writeRecords(listOf(0x1001 to ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(1).putShort(vol.toShort()).array()))
                    }
                    if (body.has("tempo") && !body.isNull("tempo")) {
                        val bpm = body.getInt("tempo").coerceIn(40, 250)
                        writeRecords(listOf(0x1001 to ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(2).putShort(bpm.toShort()).array()))
                    }
                    if (body.has("playing") && !body.isNull("playing")) {
                        val pl = if (body.getBoolean("playing")) 1 else 0
                        writeRecords(listOf(0x1011 to byteArrayOf(0, 0, pl.toByte(), 0)))
                    }
                    Thread.sleep(60)
                    readSettingsLocked()
                }
                "/api/drum/live" -> drumLiveReadLocked()
                "/api/drum/live/write" -> {
                    val slot = body.getInt("slot").coerceIn(0, 99)
                    val rev = body.optInt("revision", 0)
                    val pat = body.getJSONObject("pattern")
                    drumLiveWriteLocked(slot, rev, pat)
                }
                "/api/drum/bank/save" -> {
                    val slot = body.getInt("slot").coerceIn(0, 99)
                    val pat = body.getJSONObject("pattern")
                    drumBankSaveSlotLocked(slot, pat)
                }
                "/api/midi/cc" -> {
                    sendMidiCcRaw(body.getInt("cc"), body.getInt("value"), body.optInt("channel", 1) - 1)
                    JSONObject().put("ok", true)
                }
                else -> throw UnsupportedOperationException("Función disponible solo conectado al PC ($path)")
            }
            } finally {
                ioLock.unlock()
            }
        } finally {
            interactivePending.decrementAndGet()
        }
    }

    // ==================== DIRECT USB-OTG NAM A2 LITE & USER IR (.WAV) UPLOADERS ====================

    private fun sanitizeAscii16(raw: String, fallback: String): String {
        val cleaned = raw.trim().replace(Regex("[^A-Za-z0-9 _.-]"), "_").take(16).trim()
        return if (cleaned.isNotEmpty()) cleaned else fallback
    }

    private fun parseNamA2LiteWeights(rawJson: ByteArray): ByteArray {
        val root = JSONObject(String(rawJson, Charsets.UTF_8))
        fun tryModel(m: JSONObject?): DoubleArray? {
            if (m == null) return null
            if (m.optString("architecture") != "WaveNet") return null
            val sr = m.optDouble("sample_rate", 0.0)
            if (sr != 48000.0) return null
            val weights = m.optJSONArray("weights") ?: return null
            if (weights.length() != 1871) return null
            val out = DoubleArray(1871)
            for (i in 0 until 1871) {
                val v = weights.optDouble(i, Double.NaN)
                if (v.isNaN() || v.isInfinite()) return null
                out[i] = v
            }
            val cfg = m.optJSONObject("config") ?: return null
            val hs = cfg.optDouble("head_scale", Double.NaN)
            if (hs.isNaN() || hs <= 0.0 || out[1870] <= 0.0) return null
            return out
        }
        val found = mutableListOf<DoubleArray>()
        if (root.optString("architecture") == "SlimmableContainer") {
            val subs = root.optJSONObject("config")?.optJSONArray("submodels")
            if (subs != null) {
                for (i in 0 until subs.length()) {
                    val cand = tryModel(subs.optJSONObject(i)?.optJSONObject("model"))
                    if (cand != null) found.add(cand)
                }
            }
        } else {
            val cand = tryModel(root)
            if (cand != null) found.add(cand)
        }
        if (found.size != 1) {
            throw IllegalArgumentException(
                "El archivo .nam debe ser WaveNet A2 Lite a 48 kHz (1871 pesos). Los modelos Standard/Feather grandes no entran en el bloque NAM A2 Lite."
            )
        }
        val w = found[0]
        val ordered = FloatArray(1871)
        var dst = 0
        for (i in 0 until 3) ordered[dst++] = w[i].toFloat()
        var at = 3
        for (layer in 0 until 23) {
            val k = if (layer == 14 || layer == 15) 15 else 6
            for (t in 0 until k) {
                for (i in 0 until 3) {
                    for (o in 0 until 3) {
                        ordered[dst++] = w[at + (o * 3 + i) * k + t].toFloat()
                    }
                }
            }
            at += 9 * k
            for (j in 0 until 6) ordered[dst++] = w[at + j].toFloat()
            for (i in 0 until 3) {
                for (o in 0 until 3) {
                    ordered[dst++] = w[at + 6 + o * 3 + i].toFloat()
                }
            }
            for (j in 15 until 18) ordered[dst++] = w[at + j].toFloat()
            at += 18
        }
        for (t in 0 until 16) {
            for (i in 0 until 3) {
                ordered[dst++] = w[at + i * 16 + t].toFloat()
            }
        }
        for (j in (at + 48) until 1871) ordered[dst++] = w[j].toFloat()
        if (dst != 1871) throw IllegalStateException("Error interno de layout de pesos NAM.")
        val bb = ByteBuffer.allocate(1871 * 4).order(ByteOrder.LITTLE_ENDIAN)
        for (f in ordered) bb.putFloat(f)
        return bb.array()
    }

    private fun uploadNamLocked(slot: Int, name: String, rawJson: ByteArray): JSONObject {
        if ((usbCapabilities and 1536) != 1536) {
            throw UnsupportedOperationException("Tu firmware actual no expone subida NAM por USB-OTG (requiere Goaltoday MX42/MX43).")
        }
        val cleanName = sanitizeAscii16(name, "NAM_${slot + 1}").replace('.', '_')
        val weights = parseNamA2LiteWeights(rawJson)
        val record = ByteArray(7552)
        val bb = ByteBuffer.wrap(record).order(ByteOrder.LITTLE_ENDIAN)
        bb.putInt(0, 0x314D414E) // "NAM1"
        bb.putInt(4, slot)
        bb.putInt(8, crc32Bytes(weights))
        bb.putInt(12, 0x41324C31) // "A2L1"
        val nb = cleanName.toByteArray(Charsets.US_ASCII)
        System.arraycopy(nb, 0, record, 16, minOf(16, nb.size))
        System.arraycopy(weights, 0, record, 64, weights.size)
        val recCrc = crc32Bytes(record)

        // Ensure target NAM slot is not selected in active preset
        parseAndBuildState(readActivePresetRaw())
        val targetCode = 0xEA0B0000.toInt() or slot
        if (activeCodes.any { it == targetCode }) {
            throw IllegalStateException("El slot NAM ${slot + 1} está seleccionado en el preset actual. Elegí otro modelo/slot antes de sobrescribirlo.")
        }

        val info = mxeRequest(5, 0, arg0 = slot, timeoutMs = 1500)
            ?: throw IllegalStateException("La GP-200 no respondió al consultar el slot NAM ${slot + 1}.")
        if (info.status != 0 || info.arg0 != 7552 || info.arg1 != 0) {
            throw IllegalStateException("El slot NAM ${slot + 1} no está libre para escritura (status=${info.status}, flags=${info.arg1}).")
        }
        val infoRev = info.revision

        val begin = mxeRequest(5, 1, revision = infoRev, arg0 = slot, arg1 = 7552, timeoutMs = 1500)
            ?: throw IllegalStateException("NAM BEGIN sin respuesta.")
        if (begin.status != 0 || begin.revision != infoRev || begin.arg1 == 0) {
            throw IllegalStateException("NAM BEGIN rechazado (status=${begin.status}).")
        }
        val token = begin.arg1
        val step = maxOf(64, usbMaxChunk)
        var off = 0
        while (off < record.size) {
            val end = minOf(record.size, off + step)
            val part = record.copyOfRange(off, end)
            val ch = mxeRequest(5, 2, revision = infoRev, arg0 = off, arg1 = token, payload = part, timeoutMs = 1500)
                ?: throw IllegalStateException("Timeout subiendo bloque NAM en offset $off.")
            if (ch.status != 0 || ch.arg1 != token) {
                throw IllegalStateException("Bloque NAM rechazado en offset $off (status=${ch.status}).")
            }
            off = end
        }
        val commit = mxeRequest(5, 3, revision = infoRev, arg0 = slot, arg1 = token, timeoutMs = 16000)
            ?: throw IllegalStateException("Timeout confirmando escritura NAM en Flash.")
        if (commit.status != 0 || commit.revision != recCrc) {
            throw IllegalStateException("Commit NAM falló (status=${commit.status}).")
        }
        Thread.sleep(150)
        refreshMxeCatalogLocked()
        return JSONObject().apply {
            put("ok", true)
            put("slot", slot)
            put("name", cleanName)
            put("slots", namSlotsJson().getJSONArray("slots"))
        }
    }

    private fun uploadUserIrLocked(slot: Int, name: String, wav: ByteArray): JSONObject {
        if (wav.size < 44 || String(wav, 0, 4, Charsets.US_ASCII) != "RIFF" || String(wav, 8, 4, Charsets.US_ASCII) != "WAVE") {
            throw IllegalArgumentException("El archivo no es un WAV RIFF válido.")
        }
        val wbb = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN)
        val declared = wbb.getInt(4).toLong() and 0xFFFFFFFFL
        val end = minOf(wav.size.toLong(), declared + 8L).toInt()
        var pos = 12
        var fmt = 0; var channels = 0; var rate = 0; var align = 0; var bits = 0
        var dataStart = -1; var dataLen = 0
        while (pos + 8 <= end) {
            val cid = String(wav, pos, 4, Charsets.US_ASCII)
            val csize = wbb.getInt(pos + 4)
            val bStart = pos + 8
            val bEnd = bStart + csize
            if (csize < 0 || bEnd > wav.size) throw IllegalArgumentException("Chunk WAV truncado.")
            if (cid == "fmt " && csize >= 16) {
                fmt = wbb.getShort(bStart).toInt() and 0xFFFF
                channels = wbb.getShort(bStart + 2).toInt() and 0xFFFF
                rate = wbb.getInt(bStart + 4)
                align = wbb.getShort(bStart + 12).toInt() and 0xFFFF
                bits = wbb.getShort(bStart + 14).toInt() and 0xFFFF
                if (fmt == 0xFFFE && csize >= 40) {
                    fmt = wbb.getInt(bStart + 24)
                }
            } else if (cid == "data" && dataStart < 0) {
                dataStart = bStart
                dataLen = csize
            }
            pos = bEnd + (csize and 1)
        }
        val isInt = fmt == 1 && (bits == 16 || bits == 24 || bits == 32)
        val isFlt = fmt == 3 && bits == 32
        if ((!isInt && !isFlt) || channels !in 1..2 || rate !in 8000..384000 || align != (bits / 8) * channels || dataStart < 0 || dataLen < align) {
            throw IllegalArgumentException("Formato WAV no soportado ($channels ch, $rate Hz, $bits-bit). Usá PCM 16/24/32 o Float32.")
        }
        val totalFrames = dataLen / align
        val neededSrc = minOf(totalFrames, kotlin.math.ceil(1024.0 * (rate.toDouble() / 44100.0)).toInt() + 16)
        val samples = DoubleArray(neededSrc)
        for (i in 0 until neededSrc) {
            val off = dataStart + i * align
            samples[i] = when {
                isFlt -> {
                    val f = wbb.getFloat(off).toDouble()
                    if (f.isFinite()) f else 0.0
                }
                bits == 16 -> wbb.getShort(off).toDouble() / 32768.0
                bits == 24 -> {
                    var iv = (wav[off].toInt() and 0xFF) or ((wav[off + 1].toInt() and 0xFF) shl 8) or ((wav[off + 2].toInt() and 0xFF) shl 16)
                    if ((iv and 0x800000) != 0) iv -= 0x1000000
                    iv.toDouble() / 8388608.0
                }
                else -> wbb.getInt(off).toDouble() / 2147483648.0
            }
        }
        val resampled = DoubleArray(1024)
        if (samples.isNotEmpty()) {
            if (rate == 44100) {
                for (i in 0 until minOf(1024, samples.size)) resampled[i] = samples[i]
            } else {
                val ratio = rate.toDouble() / 44100.0
                val outLen = minOf(1024, maxOf(1, (samples.size / ratio).toInt()))
                for (i in 0 until outLen) {
                    val p = i * ratio
                    val idx = p.toInt()
                    val frac = p - idx
                    resampled[i] = if (idx >= samples.size - 1) samples[samples.size - 1]
                    else samples[idx] * (1.0 - frac) + samples[idx + 1] * frac
                }
            }
        }
        val cleanName = sanitizeAscii16(name, "User_IR")
        val payload = ByteArray(4120)
        val pbb = ByteBuffer.wrap(payload).order(ByteOrder.LITTLE_ENDIAN)
        pbb.putShort(0, slot.toShort())
        val nb = cleanName.toByteArray(Charsets.US_ASCII)
        System.arraycopy(nb, 0, payload, 8, minOf(16, nb.size))
        for (i in 0 until 1024) {
            val s = resampled[i]
            val q = when {
                !s.isFinite() -> 0
                s <= -1.0 -> -0x800000
                s >= 1.0 -> 0x7FFFFF
                else -> kotlin.math.round(s * 8388607.0).toInt().coerceIn(-0x800000, 0x7FFFFF)
            }
            pbb.putInt(24 + i * 4, q)
        }
        var sum = 0L
        for (i in 24 until 4120) sum += (payload[i].toInt() and 0xFF)
        pbb.putInt(4, (sum and 0xFFFFFFFFL).toInt())

        writeRecords(listOf(0x100A to payload))
        val deadline = SystemClock.elapsedRealtime() + 3000L
        var confirmed = false
        while (SystemClock.elapsedRealtime() < deadline) {
            Thread.sleep(150)
            val q = ByteArray(24)
            ByteBuffer.wrap(q).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
            q[2] = 1
            val recs = exchangeRecords(0x11, listOf(0x1009 to q), 180) { list ->
                list.any { (rt, rv) ->
                    rt == 0x1009 && rv.size == 24 &&
                        (ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
                }
            }
            val rv = recs?.firstOrNull { (rt, v) ->
                rt == 0x1009 && v.size == 24 &&
                    (ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
            }?.second
            if (rv != null) {
                val stVal = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(2).toInt() and 0xFFFF
                val rawNm = rv.copyOfRange(8, 24)
                val z = rawNm.indexOf(0.toByte())
                val curName = String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.ISO_8859_1).trim()
                usbUserIrs[slot] = Triple(slot, stVal, curName)
                if (stVal == 0 && curName.trimEnd() == cleanName.trimEnd()) {
                    confirmed = true
                    break
                }
            }
        }
        return JSONObject().apply {
            put("ok", true)
            put("confirmed", confirmed)
            put("slot", slot)
            put("name", cleanName)
            put("irs", userIrsJson().getJSONArray("slots"))
        }
    }

    private fun renameNamLocked(slot: Int, newName: String): JSONObject {
        if ((usbCapabilities and 1536) != 1536) {
            throw UnsupportedOperationException("Tu firmware actual no expone renombrado NAM por USB-OTG.")
        }
        val cleanName = sanitizeAscii16(newName, "NAM_${slot + 1}").replace('.', '_')
        parseAndBuildState(readActivePresetRaw())
        val targetCode = 0xEA0B0000.toInt() or slot
        if (activeCodes.any { it == targetCode }) {
            throw IllegalStateException("El slot NAM ${slot + 1} está seleccionado en el preset actual. Elegí otro modelo antes de renombrarlo.")
        }
        val info = mxeRequest(5, 0, arg0 = slot, timeoutMs = 1500)
            ?: throw IllegalStateException("La GP-200 no respondió al leer NAM ${slot + 1}.")
        if (info.status != 0 || info.arg0 != 7552 || info.arg1 != 0) {
            throw IllegalStateException("El slot NAM ${slot + 1} no está disponible (status=${info.status}).")
        }
        val infoRev = info.revision
        val orig = ByteArray(7552)
        val step = maxOf(64, usbMaxChunk)
        var off = 0
        while (off < orig.size) {
            val rd = mxeRequest(5, 5, revision = infoRev, arg0 = slot, arg1 = off, timeoutMs = 1500)
                ?: throw IllegalStateException("Timeout leyendo NAM existente en offset $off.")
            if (rd.status != 0 || rd.payload.isEmpty()) throw IllegalStateException("Error leyendo NAM existente (status=${rd.status}).")
            val copyLen = minOf(rd.payload.size, orig.size - off)
            System.arraycopy(rd.payload, 0, orig, off, copyLen)
            off += copyLen
        }
        val obb = ByteBuffer.wrap(orig).order(ByteOrder.LITTLE_ENDIAN)
        if (obb.getInt(0) != 0x314D414E || obb.getInt(12) != 0x41324C31) {
            throw IllegalStateException("El slot NAM ${slot + 1} está vacío o no es A2 Lite.")
        }
        for (i in 16 until 32) orig[i] = 0
        val nb = cleanName.toByteArray(Charsets.US_ASCII)
        System.arraycopy(nb, 0, orig, 16, minOf(16, nb.size))
        val recCrc = crc32Bytes(orig)

        val begin = mxeRequest(5, 1, revision = infoRev, arg0 = slot, arg1 = 7552, timeoutMs = 1500)
            ?: throw IllegalStateException("NAM BEGIN sin respuesta.")
        if (begin.status != 0 || begin.arg1 == 0) throw IllegalStateException("NAM BEGIN rechazado (status=${begin.status}).")
        val token = begin.arg1
        off = 0
        while (off < orig.size) {
            val end = minOf(orig.size, off + step)
            val part = orig.copyOfRange(off, end)
            val ch = mxeRequest(5, 2, revision = infoRev, arg0 = off, arg1 = token, payload = part, timeoutMs = 1500)
                ?: throw IllegalStateException("Timeout enviando bloque NAM.")
            if (ch.status != 0) throw IllegalStateException("Bloque NAM rechazado (status=${ch.status}).")
            off = end
        }
        val commit = mxeRequest(5, 3, revision = infoRev, arg0 = slot, arg1 = token, timeoutMs = 16000)
            ?: throw IllegalStateException("Timeout confirmando renombrado NAM.")
        if (commit.status != 0 || commit.revision != recCrc) {
            throw IllegalStateException("Commit de renombrado NAM falló (status=${commit.status}).")
        }
        Thread.sleep(140)
        refreshMxeCatalogLocked()
        return JSONObject().put("ok", true).put("slot", slot).put("name", cleanName).put("slots", namSlotsJson().getJSONArray("slots"))
    }

    private fun getBankLevelsLocked(bank: Int): JSONObject {
        val b = bank.coerceIn(0, 63)
        val base = b * 4
        val arr = JSONArray()
        for (k in 0 until 4) {
            val s = base + k
            var vol = activeVol
            var nm = activeName
            if (s != activeSlot) {
                val recs = readSavedSlotRecordsLocked(s)
                val r2 = recs.firstOrNull { it.first == 2 && it.second.size >= 32 }?.second
                if (r2 != null) {
                    val bb = ByteBuffer.wrap(r2).order(ByteOrder.LITTLE_ENDIAN)
                    vol = (bb.getShort(4).toInt() and 0xFFFF).coerceIn(0, 100)
                    val endIdx = (16 until 32).firstOrNull { r2[it].toInt() == 0 } ?: 32
                    nm = String(r2, 16, endIdx - 16, Charsets.US_ASCII).trim()
                }
            }
            val posStr = "%02d-%c".format(b + 1, 'A' + k)
            arr.put(JSONObject().apply {
                put("slot", s)
                put("letter", "ABCD"[k].toString())
                put("position", posStr)
                put("name", nm.ifEmpty { posStr })
                put("volume", vol)
                put("active", s == activeSlot)
            })
        }
        return JSONObject().apply {
            put("bank", b)
            put("bankLabel", "BANCO %02d".format(b + 1))
            put("activeSlot", activeSlot)
            put("slots", arr)
        }
    }

    private fun setBankLevelLocked(slot: Int, volume: Int, save: Boolean): JSONObject {
        val s = slot.coerceIn(0, 255)
        val vol = volume.coerceIn(0, 100)
        if (s == activeSlot) {
            val v = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(vol.toShort()).array()
            writeRecords(listOf(0 to ByteArray(4), 6 to v))
            activeVol = vol
            if (save) {
                val curRecs = readSavedSlotRecordsLocked(s).map { (t, v) ->
                    if (t == 2 && v.size >= 32) {
                        val c = v.copyOf()
                        ByteBuffer.wrap(c).order(ByteOrder.LITTLE_ENDIAN).putShort(4, vol.toShort())
                        t to c
                    } else t to v
                }
                writeSavedSlotRecordsLocked(s, curRecs)
            }
            return JSONObject().put("ok", true).put("slot", s).put("volume", vol).put("saved", save).put("state", currentStateJson())
        }
        val recs = readSavedSlotRecordsLocked(s).map { (t, v) ->
            if (t == 2 && v.size >= 32) {
                val c = v.copyOf()
                ByteBuffer.wrap(c).order(ByteOrder.LITTLE_ENDIAN).putShort(4, vol.toShort())
                t to c
            } else t to v
        }
        writeSavedSlotRecordsLocked(s, recs)
        return JSONObject().put("ok", true).put("slot", s).put("volume", vol).put("saved", true)
    }

    private fun buildPrstBytesFromRecords(recs: List<Pair<Int, ByteArray>>): ByteArray {
        val clean = recs.filter { it.first != 0 && it.first != 1 }
        var bodyLen = 0
        for ((_, v) in clean) bodyLen += 4 + v.size
        val out = ByteArray(bodyLen + 56)
        val bb = ByteBuffer.wrap(out).order(ByteOrder.LITTLE_ENDIAN)
        out[0] = 'T'.code.toByte(); out[1] = 'S'.code.toByte(); out[2] = 'R'.code.toByte(); out[3] = 'P'.code.toByte()
        bb.putShort(10, 0x0108)
        out[16] = '2'.code.toByte(); out[17] = '-'.code.toByte(); out[18] = 'P'.code.toByte(); out[19] = 'G'.code.toByte()
        bb.putShort(20, 0x0100)
        bb.putShort(22, 1)
        bb.putInt(32, 40)
        bb.putInt(36, bodyLen + 4)
        out[40] = 'M'.code.toByte(); out[41] = 'R'.code.toByte(); out[42] = 'A'.code.toByte(); out[43] = 'P'.code.toByte()
        bb.putInt(44, bodyLen + 4)
        var pos = 48
        for ((t, v) in clean) {
            bb.putShort(pos, t.toShort())
            bb.putShort(pos + 2, v.size.toShort())
            System.arraycopy(v, 0, out, pos + 4, v.size)
            pos += 4 + v.size
        }
        bb.putInt(out.size - 8, out.size - 8)
        var sum = 0L
        for (i in 0 until out.size - 4) sum = (sum + (out[i].toInt() and 0xFF)) and 0xFFFFFFFFL
        // Big-endian checksum at last 4 bytes
        out[out.size - 4] = ((sum ushr 24) and 0xFF).toByte()
        out[out.size - 3] = ((sum ushr 16) and 0xFF).toByte()
        out[out.size - 2] = ((sum ushr 8) and 0xFF).toByte()
        out[out.size - 1] = (sum and 0xFF).toByte()
        return out
    }

    private val restoreRunning = java.util.concurrent.atomic.AtomicBoolean(false)
    private val restoreCancel = java.util.concurrent.atomic.AtomicBoolean(false)
    private val restoreLock = Any()
    private var restoreDone = false
    private var restoreCancelled = false
    private var restoreError: String? = null
    private var restoreCurrent = 0
    private var restoreTotal = 0
    private var restorePct = 0
    private var restoreLabel = ""
    private var restoreScenesCount = 0
    private var restoreErrorsCount = 0

    private fun getRestoreStatusJson(): JSONObject = synchronized(restoreLock) {
        JSONObject().apply {
            put("running", restoreRunning.get())
            put("done", restoreDone)
            put("cancelled", restoreCancelled)
            put("error", restoreError ?: JSONObject.NULL)
            put("current", restoreCurrent)
            put("total", restoreTotal)
            put("pct", restorePct)
            put("currentLabel", restoreLabel)
            put("scenesRestored", restoreScenesCount)
            put("errors", restoreErrorsCount)
        }
    }

    private fun parsePrstBytesToRecords(prst: ByteArray): List<Pair<Int, ByteArray>> {
        if (prst.size < 56 || prst[0] != 'T'.code.toByte() || prst[1] != 'S'.code.toByte() || prst[2] != 'R'.code.toByte() || prst[3] != 'P'.code.toByte()) {
            throw IllegalArgumentException("Archivo .prst inválido (falta cabecera TSRP).")
        }
        var mrapOff = -1
        for (i in 32..minOf(prst.size - 8, 96)) {
            if (prst[i] == 'M'.code.toByte() && prst[i + 1] == 'R'.code.toByte() && prst[i + 2] == 'A'.code.toByte() && prst[i + 3] == 'P'.code.toByte()) {
                mrapOff = i
                break
            }
        }
        if (mrapOff < 0) throw IllegalArgumentException("Archivo .prst inválido (falta bloque MRAP).")
        val bb = ByteBuffer.wrap(prst).order(ByteOrder.LITTLE_ENDIAN)
        val blockLen = bb.getInt(mrapOff + 4)
        var pos = mrapOff + 8
        val endPos = minOf(prst.size - 8, mrapOff + 4 + blockLen)
        val recs = ArrayList<Pair<Int, ByteArray>>()
        while (pos + 4 <= endPos) {
            val rtype = bb.getShort(pos).toInt() and 0xFFFF
            val rlen = bb.getShort(pos + 2).toInt() and 0xFFFF
            pos += 4
            if (pos + rlen > endPos) break
            val payload = prst.copyOfRange(pos, pos + rlen)
            if (rtype != 0 && rtype != 1) recs.add(rtype to payload)
            pos += rlen
        }
        if (recs.isEmpty()) throw IllegalArgumentException("Archivo .prst sin registros.")
        return recs
    }

    private fun slotFromPrstFilename(name: String, fallback: Int): Int {
        val base = name.substringAfterLast('/')
        val m = Regex("^(\\d{2})-([ABCD])\\b", RegexOption.IGNORE_CASE).find(base)
        if (m != null) {
            val bank = m.groupValues[1].toInt() - 1
            val ch = "ABCD".indexOf(m.groupValues[2].uppercase()[0])
            val s = bank * 4 + ch
            if (s in 0..255) return s
        }
        return fallback.coerceIn(0, 255)
    }

    private fun startRestoreZipBackup(zipBytes: ByteArray, wantScenes: Boolean): JSONObject {
        if (restoreRunning.get()) return getRestoreStatusJson()
        val prstMap = LinkedHashMap<String, ByteArray>()
        val sceneMap = HashMap<String, ByteArray>()
        var manifestJson: JSONObject? = null
        java.util.zip.ZipInputStream(java.io.ByteArrayInputStream(zipBytes)).use { zis ->
            while (true) {
                val ent = zis.nextEntry ?: break
                val nm = ent.name
                if (!ent.isDirectory && !nm.startsWith("__MACOSX/")) {
                    val data = zis.readBytes()
                    val low = nm.lowercase()
                    when {
                        low == "manifest.json" || low.endsWith("/manifest.json") -> {
                            try { manifestJson = JSONObject(String(data, Charsets.UTF_8)) } catch (_: Exception) {}
                        }
                        low.endsWith(".prst") -> prstMap[nm] = data
                        low.endsWith(".gpscene") -> {
                            sceneMap[nm] = data
                            sceneMap[nm.substringAfterLast('/')] = data
                        }
                    }
                }
                zis.closeEntry()
            }
        }
        if (prstMap.isEmpty()) throw IllegalArgumentException("El .zip no contiene archivos .prst válidos.")

        data class RestoreItem(val slot: Int, val pos: String, val name: String, val prst: ByteArray, val sceneRaw: ByteArray?)
        val items = ArrayList<RestoreItem>()
        val manPresets = manifestJson?.optJSONArray("presets")
        if (manPresets != null && manPresets.length() > 0) {
            val byBase = prstMap.entries.associateBy { it.key.substringAfterLast('/') }
            for (i in 0 until manPresets.length()) {
                val o = manPresets.optJSONObject(i) ?: continue
                val pf = o.optString("prstFile", o.optString("file", ""))
                val raw = prstMap[pf] ?: byBase[pf.substringAfterLast('/')]?.value ?: continue
                val sl = o.optInt("slot", slotFromPrstFilename(pf, i)).coerceIn(0, 255)
                val pos = "%02d-%c".format((sl / 4) + 1, 'A' + (sl % 4))
                val sf = o.optString("sceneFile", "")
                val scRaw = if (wantScenes) {
                    sceneMap[sf] ?: sceneMap[sf.substringAfterLast('/')] ?: sceneMap[pf.dropLast(5) + ".gpscene"] ?: sceneMap[pf.substringAfterLast('/').dropLast(5) + ".gpscene"]
                } else null
                items.add(RestoreItem(sl, pos, o.optString("name", pos), raw, scRaw))
            }
        }
        if (items.isEmpty()) {
            prstMap.keys.sorted().forEachIndexed { idx, fn ->
                val raw = prstMap[fn]!!
                val sl = slotFromPrstFilename(fn, idx)
                val pos = "%02d-%c".format((sl / 4) + 1, 'A' + (sl % 4))
                val base = fn.substringAfterLast('/').dropLast(5)
                val nm = if (base.length > 5 && base[4] == '_') base.substring(5) else base
                val scRaw = if (wantScenes) (sceneMap[fn.dropLast(5) + ".gpscene"] ?: sceneMap["$base.gpscene"]) else null
                items.add(RestoreItem(sl, pos, nm, raw, scRaw))
            }
        }
        items.sortBy { it.slot }

        val total = items.size
        synchronized(restoreLock) {
            restoreCancel.set(false)
            restoreRunning.set(true)
            restoreDone = false
            restoreCancelled = false
            restoreError = null
            restoreCurrent = 0
            restoreTotal = total
            restorePct = 0
            restoreLabel = "Preparando restauración..."
            restoreScenesCount = 0
            restoreErrorsCount = 0
        }

        Thread {
            val origSlot = activeSlot
            val canScenes = wantScenes && ((usbCapabilities and 48) == 48)
            var scRestored = 0
            var errs = 0
            try {
                for ((idx, it) in items.withIndex()) {
                    if (restoreCancel.get()) {
                        synchronized(restoreLock) {
                            restoreRunning.set(false)
                            restoreCancelled = true
                            restoreLabel = "Cancelado ($idx/$total)."
                        }
                        return@Thread
                    }
                    ioLock.lock()
                    try {
                        val recs = parsePrstBytesToRecords(it.prst)
                        writeSavedSlotRecordsLocked(it.slot, recs)
                        if (canScenes && it.sceneRaw != null) {
                            try {
                                val obj = JSONObject(String(it.sceneRaw, Charsets.UTF_8))
                                val sb64 = obj.optString("sceneSnapshotBase64", "")
                                if (sb64.isNotEmpty() && obj.optBoolean("hasScenes", true)) {
                                    val scBytes = Base64.decode(sb64, Base64.DEFAULT)
                                    val selB = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(it.slot.toShort()).array()
                                    writeRecords(listOf(0x1008 to selB))
                                    Thread.sleep(70)
                                    commitMx42SceneSnapshotLocked(scBytes)
                                    scRestored++
                                }
                            } catch (_: Exception) {}
                        }
                    } catch (_: Exception) {
                        errs++
                    } finally {
                        ioLock.unlock()
                    }
                    val cur = idx + 1
                    synchronized(restoreLock) {
                        restoreCurrent = cur
                        restorePct = ((cur * 100) / maxOf(1, total))
                        restoreLabel = "${it.pos} · ${it.name}"
                        restoreScenesCount = scRestored
                        restoreErrorsCount = errs
                    }
                }
                ioLock.lock()
                try {
                    val selB = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(origSlot.toShort()).array()
                    writeRecords(listOf(0x1008 to selB))
                    Thread.sleep(80)
                    readFullStateLocked(useCachedInitial = false)
                } catch (_: Exception) {
                } finally {
                    ioLock.unlock()
                }
                synchronized(restoreLock) {
                    restoreRunning.set(false)
                    restoreDone = true
                    restorePct = 100
                    restoreScenesCount = scRestored
                    restoreErrorsCount = errs
                    restoreLabel = "✓ Restaurados ${total - errs}/$total presets" + if (scRestored > 0) " ($scRestored con Escenas)" else ""
                }
            } catch (e: Exception) {
                synchronized(restoreLock) {
                    restoreRunning.set(false)
                    restoreDone = false
                    restoreError = e.message ?: "Error restaurando backup"
                    restoreLabel = "Error: ${e.message}"
                }
            }
        }.start()
        return getRestoreStatusJson()
    }

    private fun backupSlotsZipLocked(start: Int, count: Int): JSONObject {
        val endSlot = minOf(256, start + count)
        val bos = ByteArrayOutputStream()
        var exported = 0
        java.util.zip.ZipOutputStream(bos).use { zos ->
            for (s in start until endSlot) {
                val recs = readSavedSlotRecordsLocked(s)
                val prst = buildPrstBytesFromRecords(recs)
                val r2 = recs.firstOrNull { it.first == 2 && it.second.size >= 32 }?.second
                var nm = "Preset"
                if (r2 != null) {
                    val e = (16 until 32).firstOrNull { r2[it].toInt() == 0 } ?: 32
                    nm = String(r2, 16, e - 16, Charsets.US_ASCII).trim().replace(Regex("[^A-Za-z0-9._\\- ]"), "_").ifEmpty { "Preset" }
                }
                val posLbl = "%02d-%c".format((s / 4) + 1, 'A' + (s % 4))
                zos.putNextEntry(java.util.zip.ZipEntry("${posLbl}_${nm}.prst"))
                zos.write(prst)
                zos.closeEntry()
                exported++
            }
        }
        val b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
        val fname = if (count >= 256) "GP200_Backup_256_OTG.zip" else "GP200_Banco_%02d_OTG.zip".format((start / 4) + 1)
        return JSONObject().put("ok", true).put("filename", fname).put("count", exported).put("base64", b64)
    }

    private fun exportActivePackLocked(): JSONObject {
        val recs = readSavedSlotRecordsLocked(activeSlot)
        val prst = buildPrstBytesFromRecords(recs)
        val safeName = activeName.trim().replace(Regex("[^A-Za-z0-9._\\-]"), "_").ifEmpty { "GP200_Preset" }
        val prstName = "$safeName.prst"
        var sceneJson: ByteArray? = null
        var sceneName: String? = null
        if ((usbCapabilities and 48) == 48) {
            try {
                val (scBuf, _) = readMx42SceneSnapshotLocked()
                val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
                if (pres != 0) {
                    sceneName = "$safeName.gpscene"
                    val obj = JSONObject().apply {
                        put("format", "gp200-mx42-scene-v1")
                        put("presetName", activeName)
                        put("slot", activeSlot)
                        put("sceneSnapshotBase64", Base64.encodeToString(scBuf, Base64.NO_WRAP))
                    }
                    sceneJson = obj.toString(2).toByteArray(Charsets.UTF_8)
                }
            } catch (_: Exception) {}
        }
        val bos = ByteArrayOutputStream()
        java.util.zip.ZipOutputStream(bos).use { zos ->
            val manifest = JSONObject().apply {
                put("format", "live-studio-pack-v1")
                put("presetFile", prstName)
                put("sceneFile", sceneName ?: JSONObject.NULL)
                put("hasScenes", sceneJson != null)
            }
            zos.putNextEntry(java.util.zip.ZipEntry("manifest.json"))
            zos.write(manifest.toString(2).toByteArray(Charsets.UTF_8))
            zos.closeEntry()
            zos.putNextEntry(java.util.zip.ZipEntry(prstName))
            zos.write(prst)
            zos.closeEntry()
            if (sceneName != null && sceneJson != null) {
                zos.putNextEntry(java.util.zip.ZipEntry(sceneName))
                zos.write(sceneJson)
                zos.closeEntry()
            }
        }
        return JSONObject().apply {
            put("ok", true)
            put("filename", "$safeName.gp200pack.zip")
            put("hasScenes", sceneJson != null)
            put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP))
        }
    }

    private fun exportActiveSceneOnlyLocked(): JSONObject {
        if ((usbCapabilities and 48) != 48) {
            throw UnsupportedOperationException("Tu firmware actual no expone exportación directa de Escenas por USB-OTG (requiere Goaltoday MX42/MX43 o GP Forge).")
        }
        val (scBuf, _) = readMx42SceneSnapshotLocked()
        val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
        if (pres == 0) {
            throw IllegalStateException("Este preset no tiene Escenas guardadas todavía.")
        }
        val safeName = activeName.trim().replace(Regex("[^A-Za-z0-9._\\-]"), "_").ifEmpty { "GP200_Preset" }
        val obj = JSONObject().apply {
            put("format", "gp200-mx42-scene-v1")
            put("presetName", activeName)
            put("slot", activeSlot)
            put("sceneSnapshotBase64", Base64.encodeToString(scBuf, Base64.NO_WRAP))
        }
        val raw = obj.toString(2).toByteArray(Charsets.UTF_8)
        val b64 = Base64.encodeToString(raw, Base64.NO_WRAP)
        return JSONObject().put("ok", true).put("filename", "${slotLabel(activeSlot)}_${safeName}.gpscene").put("mime", "application/json").put("count", 1).put("base64", b64)
    }

    private fun readNamRecordRawLocked(slot: Int): Pair<String, ByteArray>? {
        if ((usbCapabilities and 512) == 0) return null
        val info = mxeRequest(5, 0, arg0 = slot, timeoutMs = 600) ?: return null
        if (info.status != 0 || info.arg0 != 7552 || info.payload.size < 64) return null
        val nm = asciiTrim(info.payload, 16, 32)
        if (nm.isEmpty()) return null
        val infoRev = info.revision
        val buf = ByteArray(7552)
        var off = 0
        while (off < 7552) {
            val ch = mxeRequest(5, 5, revision = infoRev, arg0 = slot, arg1 = off, timeoutMs = 600)
                ?: throw IllegalStateException("Timeout leyendo NAM ${slot + 1} en offset $off.")
            if (ch.status != 0 || ch.payload.isEmpty()) {
                throw IllegalStateException("Error leyendo NAM ${slot + 1} (status=${ch.status}).")
            }
            val take = minOf(ch.payload.size, 7552 - off)
            System.arraycopy(ch.payload, 0, buf, off, take)
            off += take
        }
        return nm to buf
    }

    private fun exportShareBundleLocked(body: JSONObject): JSONObject {
        val kind = body.optString("kind", "presets").trim().lowercase()
        val slotsList = mutableListOf<Int>()
        val seen = LinkedHashSet<Int>()
        val banksArr = body.optJSONArray("banks")
        val banksCount = banksArr?.length() ?: 0
        var firstBank = -1
        if (banksArr != null) {
            for (i in 0 until banksArr.length()) {
                val b = banksArr.optInt(i, -1)
                if (b in 0..63) {
                    if (firstBank < 0) firstBank = b
                    for (off in 0 until 4) {
                        val s = b * 4 + off
                        if (seen.add(s)) slotsList.add(s)
                    }
                }
            }
        }
        val slotsArr = body.optJSONArray("slots")
        val explicitSlotsCount = slotsArr?.length() ?: 0
        if (slotsArr != null) {
            for (i in 0 until slotsArr.length()) {
                val s = slotsArr.optInt(i, -1)
                if (s in 0..255 && seen.add(s)) slotsList.add(s)
            }
        }

        if (kind == "nam" || kind == "nams" || kind == "captures") {
            val namSlots = slotsList.filter { it in 0..31 }
            if (namSlots.isEmpty()) throw IllegalArgumentException("Seleccioná al menos un slot NAM ocupado.")
            if ((usbCapabilities and 512) == 0) {
                throw UnsupportedOperationException("Tu firmware actual no expone lectura directa de NAM por USB-OTG.")
            }
            val items = mutableListOf<Pair<String, ByteArray>>()
            for (s in namSlots) {
                val hit = readNamRecordRawLocked(s) ?: continue
                val safe = sanitizeAscii16(hit.first, "NAM_${s + 1}").replace(' ', '_')
                items.add("NAM%02d_%s.bin".format(s + 1, safe) to hit.second)
            }
            if (items.isEmpty()) throw IllegalStateException("Los slots NAM seleccionados están vacíos.")
            if (items.size == 1) {
                return JSONObject().put("ok", true).put("filename", items[0].first).put("mime", "application/octet-stream")
                    .put("count", 1).put("base64", Base64.encodeToString(items[0].second, Base64.NO_WRAP))
            }
            val bos = ByteArrayOutputStream()
            java.util.zip.ZipOutputStream(bos).use { zos ->
                for ((fn, raw) in items) {
                    zos.putNextEntry(java.util.zip.ZipEntry(fn))
                    zos.write(raw)
                    zos.closeEntry()
                }
            }
            return JSONObject().put("ok", true).put("filename", "GP200_NAM_${items.size}_Capturas.zip").put("mime", "application/zip")
                .put("count", items.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP))
        }

        if (slotsList.isEmpty()) slotsList.add(activeSlot)
        val canReadScenes = (usbCapabilities and 48) == 48
        val incScenes = body.optBoolean("includeScenes", true) && canReadScenes

        if (kind == "scene" || kind == "scenes") {
            if (!canReadScenes) throw UnsupportedOperationException("Tu firmware actual no soporta exportar Escenas por USB-OTG.")
            if (slotsList.size == 1 && slotsList[0] == activeSlot) return exportActiveSceneOnlyLocked()
            val origSlot = activeSlot
            val items = mutableListOf<Pair<String, ByteArray>>()
            try {
                for (s in slotsList) {
                    val vSel = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(s.toShort()).array()
                    writeRecords(listOf(0x1008 to vSel))
                    Thread.sleep(150)
                    parseAndBuildState(readActivePresetRaw())
                    try {
                        val (scBuf, _) = readMx42SceneSnapshotLocked()
                        val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
                        if (pres != 0) {
                            val safe = sanitizeAscii16(activeName, "Preset").replace(' ', '_')
                            val obj = JSONObject().apply {
                                put("format", "gp200-mx42-scene-v1")
                                put("presetName", activeName)
                                put("slot", s)
                                put("sceneSnapshotBase64", Base64.encodeToString(scBuf, Base64.NO_WRAP))
                            }
                            items.add("${slotLabel(s)}_${safe}.gpscene" to obj.toString(2).toByteArray(Charsets.UTF_8))
                        }
                    } catch (_: Exception) {}
                }
            } finally {
                try {
                    val vBack = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(origSlot.toShort()).array()
                    writeRecords(listOf(0x1008 to vBack))
                    Thread.sleep(140)
                    parseAndBuildState(readActivePresetRaw())
                } catch (_: Exception) {}
            }
            if (items.isEmpty()) throw IllegalStateException("Ninguno de los presets seleccionados tiene Escenas guardadas.")
            if (items.size == 1) {
                return JSONObject().put("ok", true).put("filename", items[0].first).put("mime", "application/json")
                    .put("count", 1).put("base64", Base64.encodeToString(items[0].second, Base64.NO_WRAP))
            }
            val bos = ByteArrayOutputStream()
            java.util.zip.ZipOutputStream(bos).use { zos ->
                for ((fn, raw) in items) {
                    zos.putNextEntry(java.util.zip.ZipEntry(fn))
                    zos.write(raw)
                    zos.closeEntry()
                }
            }
            return JSONObject().put("ok", true).put("filename", "GP200_Escenas_${items.size}.zip").put("mime", "application/zip")
                .put("count", items.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP))
        }

        // Presets / Banks (with optional scenes)
        if (slotsList.size == 1 && !incScenes) {
            val s = slotsList[0]
            val recs = readSavedSlotRecordsLocked(s)
            val prst = buildPrstBytesFromRecords(recs)
            val r2 = recs.firstOrNull { it.first == 2 && it.second.size >= 32 }?.second
            val nm = if (r2 != null) asciiTrim(r2, 16, 16).ifEmpty { "Preset" } else "Preset"
            val safe = sanitizeAscii16(nm, "Preset").replace(' ', '_')
            return JSONObject().put("ok", true).put("filename", "${slotLabel(s)}_${safe}.prst").put("mime", "application/octet-stream")
                .put("count", 1).put("base64", Base64.encodeToString(prst, Base64.NO_WRAP))
        }

        val origSlot = activeSlot
        val bos = ByteArrayOutputStream()
        var exported = 0
        var scenesCount = 0
        try {
            java.util.zip.ZipOutputStream(bos).use { zos ->
                for (s in slotsList) {
                    val recs = readSavedSlotRecordsLocked(s)
                    val prst = buildPrstBytesFromRecords(recs)
                    val r2 = recs.firstOrNull { it.first == 2 && it.second.size >= 32 }?.second
                    val nm = if (r2 != null) asciiTrim(r2, 16, 16).ifEmpty { "Preset" } else "Preset"
                    val safe = sanitizeAscii16(nm, "Preset").replace(' ', '_')
                    val pos = slotLabel(s)
                    zos.putNextEntry(java.util.zip.ZipEntry("${pos}_${safe}.prst"))
                    zos.write(prst)
                    zos.closeEntry()
                    exported++
                    if (incScenes) {
                        try {
                            val vSel = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(s.toShort()).array()
                            writeRecords(listOf(0x1008 to vSel))
                            Thread.sleep(130)
                            val (scBuf, _) = readMx42SceneSnapshotLocked()
                            val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
                            if (pres != 0) {
                                val obj = JSONObject().apply {
                                    put("format", "gp200-mx42-scene-v1")
                                    put("presetName", nm)
                                    put("slot", s)
                                    put("sceneSnapshotBase64", Base64.encodeToString(scBuf, Base64.NO_WRAP))
                                }
                                zos.putNextEntry(java.util.zip.ZipEntry("${pos}_${safe}.gpscene"))
                                zos.write(obj.toString(2).toByteArray(Charsets.UTF_8))
                                zos.closeEntry()
                                scenesCount++
                            }
                        } catch (_: Exception) {}
                    }
                }
                val manifest = JSONObject().apply {
                    put("format", "live-studio-share-bundle-v1")
                    put("kind", kind)
                    put("count", exported)
                    put("scenesCount", scenesCount)
                }
                zos.putNextEntry(java.util.zip.ZipEntry("manifest.json"))
                zos.write(manifest.toString(2).toByteArray(Charsets.UTF_8))
                zos.closeEntry()
            }
        } finally {
            if (incScenes) {
                try {
                    val vBack = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(origSlot.toShort()).array()
                    writeRecords(listOf(0x1008 to vBack))
                    Thread.sleep(130)
                    parseAndBuildState(readActivePresetRaw())
                } catch (_: Exception) {}
            }
        }
        val zipName = when {
            banksCount == 1 && explicitSlotsCount == 0 && firstBank >= 0 -> "GP200_Banco_%02d.zip".format(firstBank + 1)
            banksCount > 1 && explicitSlotsCount == 0 -> "GP200_${banksCount}_Bancos.zip"
            exported == 1 -> "GP200_Preset_Pack.gp200pack.zip"
            else -> "GP200_${exported}_Presets.zip"
        }
        return JSONObject().put("ok", true).put("filename", zipName).put("mime", "application/zip")
            .put("count", exported).put("scenesCount", scenesCount)
            .put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP))
    }

    private fun syncVaultFromUsbLocked(start: Int, count: Int, includeScenes: Boolean, includeNams: Boolean): JSONObject {
        val baseDir = java.io.File(context.filesDir, "gp200_vault")
        val pDir = java.io.File(baseDir, "presets").apply { if (!exists()) mkdirs() }
        val sDir = java.io.File(baseDir, "scenes").apply { if (!exists()) mkdirs() }
        val nDir = java.io.File(baseDir, "nams").apply { if (!exists()) mkdirs() }
        val metaFile = java.io.File(baseDir, "vault-meta.json")
        val meta = try { if (metaFile.isFile) JSONObject(metaFile.readText(Charsets.UTF_8)) else JSONObject() } catch (_: Exception) { JSONObject() }
        val names = meta.optJSONObject("names") ?: JSONObject().also { meta.put("names", it) }
        val namNames = meta.optJSONObject("nams") ?: JSONObject().also { meta.put("nams", it) }

        val endSlot = minOf(256, start + count)
        val canSc = includeScenes && ((usbCapabilities and 48) == 48)
        val origSlot = activeSlot
        var pCount = 0
        var scCount = 0
        var namCount = 0

        try {
            for (s in start until endSlot) {
                val recs = readSavedSlotRecordsLocked(s)
                val prst = buildPrstBytesFromRecords(recs)
                val r2 = recs.firstOrNull { it.first == 2 && it.second.size >= 32 }?.second
                val nm = if (r2 != null) asciiTrim(r2, 16, 16).ifEmpty { "Preset %03d".format(s + 1) } else "Preset %03d".format(s + 1)
                java.io.File(pDir, "%03d.prst".format(s)).writeBytes(prst)
                names.put(s.toString(), nm)
                pCount++
                if (canSc) {
                    try {
                        val vSel = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(s.toShort()).array()
                        writeRecords(listOf(0x1008 to vSel))
                        Thread.sleep(115)
                        val (scBuf, _) = readMx42SceneSnapshotLocked()
                        val pres = ByteBuffer.wrap(scBuf).order(ByteOrder.LITTLE_ENDIAN).getInt(24)
                        if (pres != 0) {
                            val scObj = JSONObject().apply {
                                put("format", "gp200-mx42-scene-v1")
                                put("presetName", nm)
                                put("slot", s)
                                put("sceneSnapshotBase64", Base64.encodeToString(scBuf, Base64.NO_WRAP))
                            }
                            java.io.File(sDir, "%03d.gpscene".format(s)).writeText(scObj.toString(2), Charsets.UTF_8)
                            scCount++
                        } else {
                            val staleSc = java.io.File(sDir, "%03d.gpscene".format(s))
                            if (staleSc.exists()) staleSc.delete()
                        }
                    } catch (_: Exception) {}
                } else if (includeScenes && usbGpSnapInfo != null) {
                    try {
                        val gsRaw = gpSnapRequest(0x11, arg = s, timeoutMs = 300)
                        if (gsRaw != null && gsRaw.first == 0 && gsRaw.second.size >= 16) {
                            val scObj = JSONObject().apply {
                                put("format", "gp200-gpsnap-scene-v1")
                                put("presetName", nm)
                                put("slot", s)
                                put("gpsnapRecordBase64", Base64.encodeToString(gsRaw.second, Base64.NO_WRAP))
                            }
                            java.io.File(sDir, "%03d.gpscene".format(s)).writeText(scObj.toString(2), Charsets.UTF_8)
                            scCount++
                        } else {
                            val staleSc = java.io.File(sDir, "%03d.gpscene".format(s))
                            if (staleSc.exists()) staleSc.delete()
                        }
                    } catch (_: Exception) {}
                }
            }
            if (includeNams && (usbCapabilities and 512) != 0) {
                for (ns in 0 until 32) {
                    try {
                        val hit = readNamRecordRawLocked(ns)
                        if (hit != null) {
                            java.io.File(nDir, "%02d.bin".format(ns)).writeBytes(hit.second)
                            namNames.put(ns.toString(), hit.first)
                            namCount++
                        } else {
                            val staleN = java.io.File(nDir, "%02d.bin".format(ns))
                            if (staleN.exists()) staleN.delete()
                            namNames.remove(ns.toString())
                        }
                    } catch (_: Exception) {}
                }
            }
        } finally {
            if (canSc) {
                try {
                    val vBack = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putShort(0).putShort(origSlot.toShort()).array()
                    writeRecords(listOf(0x1008 to vBack))
                    Thread.sleep(130)
                    parseAndBuildState(readActivePresetRaw())
                } catch (_: Exception) {}
            }
        }

        synchronized(MainActivity.vaultMetaLock) {
            meta.put("syncedAt", System.currentTimeMillis())
            val tmp = java.io.File(baseDir, "vault-meta.${Thread.currentThread().id}.tmp")
            tmp.writeText(meta.toString(2), Charsets.UTF_8)
            if (metaFile.exists()) metaFile.delete()
            tmp.renameTo(metaFile)
        }
        return JSONObject().put("ok", true).put("presetCount", pCount).put("scenesCount", scCount).put("namCount", namCount)
    }

    // ==================== DIRECT USB-OTG DRUM LIVE 1/16 (MXE_SVC_DRUM = 0x44, MOD 0.8.1+) ====================
    private val drumVoices = intArrayOf(0, 1, 2, 3, 4, 5, 6, 8, 9)
    private val drumVoiceNames = arrayOf("E-Kick", "Kick", "Rim / Snare", "E-Snare", "Clap", "Snare", "Hi-Hat cerrado", "Hi-Hat abierto", "Ride")

    private fun decodeDrumPattern(raw: ByteArray): JSONObject {
        var len = raw.size
        var meterObj: JSONObject? = null
        if (len >= 6 && (raw[len - 1].toInt() and 0xFF) == 0xDA && ((raw[len - 2].toInt() and 0xE0) == 0)) {
            val b = raw[len - 2].toInt() and 0xFF
            meterObj = JSONObject().put("beats", b and 15).put("unit", if ((b and 16) != 0) 8 else 4)
            len -= 2
        }
        if (len < 4 || (len and 1) != 0) throw IllegalArgumentException("Patrón de batería inválido.")
        val endWord = (raw[len - 2].toInt() and 0xFF) or ((raw[len - 1].toInt() and 0xFF) shl 8)
        if (endWord != 0xFFFF) throw IllegalArgumentException("Patrón de batería inválido.")
        val hits = JSONArray()
        var tick = 0
        var pos = 0
        while (pos < len - 2) {
            val w = (raw[pos].toInt() and 0xFF) or ((raw[pos + 1].toInt() and 0xFF) shl 8)
            pos += 2
            if (w < 0x8000) {
                if (w == 0 || tick + w > 32767) throw IllegalArgumentException("Patrón de batería inválido.")
                tick += w
            } else {
                val voice = (w shr 8) and 0x7F
                val value = w and 0xFF
                if (voice !in drumVoices || value > 127) throw IllegalArgumentException("Patrón de batería inválido.")
                hits.put(JSONObject().put("tick", tick).put("voice", voice).put("value", value))
            }
        }
        if (tick == 0) throw IllegalArgumentException("Patrón de batería inválido.")
        return JSONObject().apply {
            put("duration", tick)
            put("hits", hits)
            if (meterObj != null) put("meter", meterObj) else put("meter", JSONObject.NULL)
        }
    }

    private fun encodeDrumPattern(pat: JSONObject): ByteArray {
        val duration = pat.getInt("duration")
        if (duration !in 1..32767) throw IllegalArgumentException("Duración de patrón inválida.")
        val hitsArr = pat.optJSONArray("hits") ?: JSONArray()
        val hits = mutableListOf<Triple<Int, Int, Int>>()
        for (i in 0 until hitsArr.length()) {
            val h = hitsArr.getJSONObject(i)
            hits.add(Triple(h.getInt("tick"), h.getInt("voice"), h.getInt("value")))
        }
        hits.sortBy { it.first }
        val perTick = HashMap<Int, Int>()
        val bos = java.io.ByteArrayOutputStream()
        fun putU16(v: Int) { bos.write(v and 0xFF); bos.write((v shr 8) and 0xFF) }
        var prev = 0
        for ((tk, voice, value) in hits) {
            if (tk !in 0 until duration || voice !in drumVoices || value !in 0..127) {
                throw IllegalArgumentException("Golpe fuera de rango.")
            }
            val c = (perTick[tk] ?: 0) + 1
            if (c > 4) throw IllegalArgumentException("Máximo 4 golpes simultáneos por tick.")
            perTick[tk] = c
            if (tk > prev) putU16(tk - prev)
            putU16(0x8000 or (voice shl 8) or value)
            prev = tk
        }
        putU16(duration - prev)
        putU16(0xFFFF)
        val meter = pat.optJSONObject("meter")
        if (meter != null) {
            val beats = meter.getInt("beats")
            val unit = meter.getInt("unit")
            putU16(0xDA00 or (if (unit == 8) 16 else 0) or (beats and 15))
        }
        val out = bos.toByteArray()
        if (out.size > 400) throw IllegalArgumentException("El patrón excede 400 bytes.")
        return out
    }

    private fun drumLiveReadLocked(expectedSlot: Int? = null): JSONObject {
        if ((usbCapabilities and 8192) == 0) {
            throw UnsupportedOperationException("Tu firmware no incluye Drum Live (requiere Goaltoday Mod 0.8.1+).")
        }
        for (attempt in 0 until 8) {
            val r = mxeRequest(0x44, 0, timeoutMs = 450)
            if (r == null) continue
            if (r.status == 4) { Thread.sleep(15); continue }
            if (r.status != 0 || r.arg0 >= 100 || r.arg1 > 1 || r.revision == 0 || r.payload.size > 400) {
                throw IllegalStateException("Respuesta Drum Live inválida (status=${r.status}).")
            }
            if (expectedSlot != null && r.arg0 != expectedSlot) {
                throw IllegalStateException("Cambió el patrón activo. Volvé a leer.")
            }
            val pat = decodeDrumPattern(r.payload)
            return JSONObject().apply {
                put("slot", r.arg0)
                put("revision", r.revision)
                put("playing", r.arg1 == 1)
                put("bytes", r.payload.size)
                put("pattern", pat)
                put("voices", JSONArray().apply { drumVoices.forEach { put(it) } })
                put("voiceNames", JSONArray().apply { drumVoiceNames.forEach { put(it) } })
                put("stepTicks", 30)
                put("lengthEditable", (usbCapabilities and 32768) != 0)
                put("bankEditable", (usbCapabilities and 16384) != 0)
            }
        }
        throw IllegalStateException("Secuenciador ocupado. Volvé a leer.")
    }

    private fun drumLiveWriteLocked(slot: Int, revision: Int, pat: JSONObject): JSONObject {
        if ((usbCapabilities and 8192) == 0) {
            throw UnsupportedOperationException("Tu firmware no incluye Drum Live (requiere Goaltoday Mod 0.8.1+).")
        }
        val desired = encodeDrumPattern(pat)
        val before = drumLiveReadLocked(slot)
        val curRev = before.getInt("revision")
        val useRev = if (revision != 0) revision else curRev
        if (curRev != useRev) throw IllegalStateException("El patrón cambió en la pedalera. Volvé a leer.")
        val r = mxeRequest(0x44, 1, arg0 = slot, revision = useRev, payload = desired, timeoutMs = 600)
            ?: throw IllegalStateException("Sin respuesta de Drum Live.")
        if (r.status == 4) throw IllegalStateException("Pedalera ocupada. Detené el looper antes de cambiar la duración.")
        if (r.status != 0 || r.arg0 != slot || r.revision != useRev || r.arg1 != 0 || r.payload.isNotEmpty()) {
            throw IllegalStateException("Edición rechazada (status=${r.status}). Volvé a leer la GP-200.")
        }
        return drumLiveReadLocked(slot)
    }

    private fun drumBankSaveSlotLocked(slot: Int, pat: JSONObject): JSONObject {
        if ((usbCapabilities and 16384) == 0) {
            throw UnsupportedOperationException("Tu firmware no incluye Drum Bank (requiere Goaltoday Mod 0.8.1+).")
        }
        val desired = encodeDrumPattern(pat)
        val padded = ByteArray(400)
        System.arraycopy(desired, 0, padded, 0, desired.size)
        val info = mxeRequest(0x44, 2, timeoutMs = 500) ?: throw IllegalStateException("Error consultando banco de batería.")
        if (info.status == 4 || info.arg1 != 1) throw IllegalStateException("Detené primero la batería y el looper antes de guardar en Flash.")
        if (info.status != 0) throw IllegalStateException("Error del banco de batería (status=${info.status}).")
        val g = info.revision
        val old = ByteArray(100 * 400)
        var i = 0
        while (i < 100) {
            val rd = mxeRequest(0x44, 3, arg0 = i, revision = g, timeoutMs = 700)
                ?: throw IllegalStateException("Error leyendo banco de batería en slot $i.")
            if (rd.status == 4) throw IllegalStateException("Detené primero la batería y el looper.")
            if (rd.status != 0 || rd.payload.size != 800) throw IllegalStateException("Error leyendo slot $i (status=${rd.status}).")
            System.arraycopy(rd.payload, 0, old, i * 400, 800)
            i += 2
        }
        val wanted = old.copyOf()
        System.arraycopy(padded, 0, wanted, slot * 400, 400)
        if (wanted.contentEquals(old)) return JSONObject().put("ok", true).put("changed", false).put("slot", slot).put("revision", g)
        val crc32 = java.util.zip.CRC32().apply { update(wanted) }.value.toInt()
        val beg = mxeRequest(0x44, 4, arg0 = crc32, revision = g, timeoutMs = 700)
            ?: throw IllegalStateException("No se pudo iniciar la grabación del banco.")
        if (beg.status != 0 || beg.arg1 == 0) throw IllegalStateException("Grabación rechazada (status=${beg.status}).")
        val token = beg.arg1
        i = 0
        while (i < 100) {
            val chunk = wanted.copyOfRange(i * 400, (i + 2) * 400)
            val wr = mxeRequest(0x44, 5, arg0 = i, arg1 = token, revision = g, payload = chunk, timeoutMs = 800)
                ?: throw IllegalStateException("Error enviando bloque $i del banco.")
            if (wr.status != 0 || wr.arg0 != i + 2) throw IllegalStateException("Error en bloque $i (status=${wr.status}).")
            i += 2
        }
        val fin = mxeRequest(0x44, 6, arg0 = 100, arg1 = token, revision = g, timeoutMs = 4500)
            ?: throw IllegalStateException("Sin confirmación al grabar el banco en Flash.")
        if (fin.status != 0) throw IllegalStateException("Commit Flash rechazado (status=${fin.status}).")
        return JSONObject().put("ok", true).put("changed", true).put("slot", slot).put("revision", fin.revision)
    }

    // ==================== DIRECT USB-OTG GP-200 SNAPTONE SLOTS (0x1012 - 0x1015) ====================
    private fun querySnapToneSlotLocked(slot: Int): Pair<Int, String> {
        val q = ByteArray(24)
        ByteBuffer.wrap(q).order(ByteOrder.LITTLE_ENDIAN).putShort(0, slot.toShort())
        q[2] = 1
        val recs = exchangeRecords(0x11, listOf(0x1012 to q), 220) { list ->
            list.any { (rt, rv) ->
                rt == 0x1012 && rv.size >= 24 &&
                    (ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
            }
        }
        val rv = recs?.firstOrNull { (rt, v) ->
            rt == 0x1012 && v.size >= 24 &&
                (ByteBuffer.wrap(v).order(ByteOrder.LITTLE_ENDIAN).getShort(0).toInt() and 0xFFFF) == slot
        }?.second ?: return 1 to ""
        val stVal = ByteBuffer.wrap(rv).order(ByteOrder.LITTLE_ENDIAN).getShort(2).toInt() and 0xFFFF
        val rawNm = rv.copyOfRange(8, 24)
        val z = rawNm.indexOf(0.toByte())
        val nm = String(if (z >= 0) rawNm.copyOfRange(0, z) else rawNm, Charsets.ISO_8859_1).trim()
        return stVal to nm
    }

    private fun listSnapTonesLocked(): JSONObject {
        val arr = JSONArray()
        var misses = 0
        for (s in 0 until 10) {
            val (stVal, nm) = if (misses >= 3) (1 to "") else try {
                val p = querySnapToneSlotLocked(s)
                misses = 0
                p
            } catch (_: Exception) {
                misses++
                1 to ""
            }
            val blk = if (s < 5) "AMP" else "DST"
            val used = stVal == 0 && nm.isNotEmpty()
            arr.put(JSONObject().apply {
                put("slot", s)
                put("block", blk)
                put("label", "$blk SnapTone ${(s % 5) + 1}")
                put("name", nm)
                put("used", used)
                put("state", stVal)
            })
        }
        return JSONObject().put("slots", arr)
    }

    private fun uploadSnapToneLocked(slot: Int, name: String, blob: ByteArray): JSONObject {
        if (blob.size != 0x1288 || blob[0] != 'V'.code.toByte() || blob[1] != 'T'.code.toByte() ||
            blob[2] != 'S'.code.toByte() || blob[3] != 'I'.code.toByte()
        ) {
            throw IllegalArgumentException("Blob SnapTone GP-200 inválido (${blob.size} B, esperado 4744 B VTSI).")
        }
        val clean = sanitizeAscii16(name, "SnapTone").take(15).ifEmpty { "SnapTone_${slot + 1}" }
        val payload = ByteArray(24 + 0x2000)
        System.arraycopy(blob, 0, payload, 24, blob.size)
        var sum = 0L
        for (i in 24 until payload.size) sum += (payload[i].toInt() and 0xFF)
        val pbb = ByteBuffer.wrap(payload).order(ByteOrder.LITTLE_ENDIAN)
        pbb.putShort(0, slot.toShort())
        pbb.putShort(2, 0)
        pbb.putInt(4, (sum and 0xFFFFFFFFL).toInt())
        val nb = clean.toByteArray(Charsets.US_ASCII)
        System.arraycopy(nb, 0, payload, 8, minOf(15, nb.size))

        writeRecords(listOf(0x1013 to payload))
        val deadline = SystemClock.elapsedRealtime() + 5000L
        var confirmed = false
        while (SystemClock.elapsedRealtime() < deadline) {
            Thread.sleep(200)
            val (stVal, curName) = querySnapToneSlotLocked(slot)
            if (stVal == 0 && curName.trimEnd() == clean.trimEnd()) {
                confirmed = true
                break
            }
        }
        return JSONObject().apply {
            put("ok", true)
            put("confirmed", confirmed)
            put("slot", slot)
            put("name", clean)
            put("slots", listSnapTonesLocked().getJSONArray("slots"))
        }
    }
}
