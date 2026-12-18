package com.livestage.app

import android.content.Context
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiInputPort
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Standard USB-MIDI / BLE-MIDI bidirectional driver for M-VAVE / M-EFCS pedals
 * (Tank-G, Blackbox, Chocolate / Chocolate Plus, Cube Baby, MK-300, SMC-Mixer, etc.)
 * and generic MIDI controllers.
 */
class MvaveUsbMidi(
    private val context: Context,
    private val onIncomingMidi: (Int, Int, Int) -> Unit
) {
    private val midiManager: MidiManager? = context.getSystemService(Context.MIDI_SERVICE) as? MidiManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioLock = Any()

    @Volatile private var midiDevice: MidiDevice? = null
    @Volatile private var inPort: MidiInputPort? = null
    @Volatile private var outPort: MidiOutputPort? = null
    @Volatile var connectedName: String = ""
        private set

    fun listDevices(): JSONArray {
        val arr = JSONArray()
        val mm = midiManager ?: return arr
        try {
            @Suppress("DEPRECATION")
            val infos = mm.devices
            for (info in infos) {
                val p = info.properties
                val name = p.getString(MidiDeviceInfo.PROPERTY_NAME)
                    ?: p.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
                    ?: "MIDI #${info.id}"
                val mfr = p.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER) ?: ""
                val low = "$name $mfr".lowercase()
                val isMvave = low.contains("m-vave") || low.contains("mvave") || low.contains("sinco") ||
                    low.contains("chocolate") || low.contains("tank") || low.contains("blackbox") ||
                    low.contains("cube") || low.contains("m-efcs") || low.contains("mk-300") || low.contains("smc")
                arr.put(JSONObject().apply {
                    put("id", info.id)
                    put("name", name)
                    put("manufacturer", mfr)
                    put("inputs", info.inputPortCount)
                    put("outputs", info.outputPortCount)
                    put("isMvave", isMvave)
                })
            }
        } catch (_: Exception) {}
        return arr
    }

    fun connect(deviceId: Int): Pair<Boolean, String> {
        disconnect()
        val mm = midiManager ?: return Pair(false, "Este Android no tiene servicio MIDI habilitado.")
        @Suppress("DEPRECATION")
        val infos = try { mm.devices } catch (_: Exception) { emptyArray() }
        if (infos.isEmpty()) {
            return Pair(false, "No se detectó ningún pedal USB-MIDI. Conectá tu M-VAVE con cable USB-C OTG.")
        }
        val target = if (deviceId >= 0) {
            infos.firstOrNull { it.id == deviceId }
        } else {
            infos.firstOrNull { info ->
                val p = info.properties
                val s = "${p.getString(MidiDeviceInfo.PROPERTY_NAME)} ${p.getString(MidiDeviceInfo.PROPERTY_PRODUCT)} ${p.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER)}".lowercase()
                s.contains("m-vave") || s.contains("mvave") || s.contains("sinco") || s.contains("chocolate") || s.contains("tank") || s.contains("blackbox") || s.contains("cube")
            } ?: infos.firstOrNull()
        } ?: return Pair(false, "Dispositivo MIDI no encontrado.")

        val latch = CountDownLatch(1)
        var opened: MidiDevice? = null
        try {
            mm.openDevice(target, { dev ->
                opened = dev
                latch.countDown()
            }, mainHandler)
            latch.await(4, TimeUnit.SECONDS)
        } catch (e: Exception) {
            return Pair(false, "Error abriendo MIDI: ${e.message}")
        }
        val dev = opened ?: return Pair(false, "No se pudo abrir el puerto USB-MIDI del pedal.")
        val p = target.properties
        val label = p.getString(MidiDeviceInfo.PROPERTY_NAME)
            ?: p.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
            ?: "M-VAVE USB-MIDI"

        try {
            midiDevice = dev
            if (target.inputPortCount > 0) {
                inPort = dev.openInputPort(0)
            }
            if (target.outputPortCount > 0) {
                val op = dev.openOutputPort(0)
                op?.connect(object : MidiReceiver() {
                    override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
                        var i = offset
                        val end = offset + count
                        while (i < end) {
                            val st = msg[i].toInt() and 0xFF
                            val type = st and 0xF0
                            if (type == 0xC0 || type == 0xD0) {
                                val d1 = if (i + 1 < end) (msg[i + 1].toInt() and 0x7F) else 0
                                onIncomingMidi(st, d1, 0)
                                i += 2
                            } else if (type == 0x80 || type == 0x90 || type == 0xA0 || type == 0xB0 || type == 0xE0) {
                                val d1 = if (i + 1 < end) (msg[i + 1].toInt() and 0x7F) else 0
                                val d2 = if (i + 2 < end) (msg[i + 2].toInt() and 0x7F) else 0
                                onIncomingMidi(st, d1, d2)
                                i += 3
                            } else {
                                i++
                            }
                        }
                    }
                })
                outPort = op
            }
            connectedName = label
            return Pair(true, label)
        } catch (e: Exception) {
            disconnect()
            return Pair(false, "Error iniciando puertos MIDI: ${e.message}")
        }
    }

    fun disconnect() {
        synchronized(ioLock) {
            try { inPort?.close() } catch (_: Exception) {}
            try { outPort?.close() } catch (_: Exception) {}
            try { midiDevice?.close() } catch (_: Exception) {}
            inPort = null
            outPort = null
            midiDevice = null
            connectedName = ""
        }
    }

    fun sendProgramChange(channel: Int, program: Int): Boolean {
        val ch = channel.coerceIn(0, 15)
        val pg = program.coerceIn(0, 127)
        return sendRaw(byteArrayOf((0xC0 or ch).toByte(), pg.toByte()))
    }

    fun sendControlChange(channel: Int, cc: Int, value: Int): Boolean {
        val ch = channel.coerceIn(0, 15)
        val c = cc.coerceIn(0, 127)
        val v = value.coerceIn(0, 127)
        return sendRaw(byteArrayOf((0xB0 or ch).toByte(), c.toByte(), v.toByte()))
    }

    fun sendSysexHex(hexStr: String): Boolean {
        val clean = hexStr.replace(Regex("[^0-9A-Fa-f]"), "")
        if (clean.length < 4 || clean.length % 2 != 0) return false
        val bytes = ByteArray(clean.length / 2) { idx ->
            clean.substring(idx * 2, idx * 2 + 2).toInt(16).toByte()
        }
        return sendRaw(bytes)
    }

    private fun sendRaw(bytes: ByteArray): Boolean {
        synchronized(ioLock) {
            val ip = inPort ?: return false
            return try {
                ip.send(bytes, 0, bytes.size)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
