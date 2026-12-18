package com.livestage.app

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

class ApkFileProvider : ContentProvider() {

    companion object {
        const val AUTHORITY = "com.livestage.app.apkprovider"
        val UPDATE_URI: Uri = Uri.parse("content://$AUTHORITY/update.apk")
        fun exportUri(filename: String): Uri = Uri.parse("content://$AUTHORITY/exports/${Uri.encode(filename)}")
    }

    override fun onCreate(): Boolean = true

    private fun targetFile(uri: Uri): File {
        val ctx = context ?: throw FileNotFoundException("No context")
        val segs = uri.pathSegments
        if (segs.size == 2 && segs[0] == "exports") {
            val safe = segs[1].replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim()
            if (safe.isEmpty() || safe.contains("..")) throw FileNotFoundException("Invalid export name")
            return File(File(ctx.cacheDir, "exports"), safe)
        }
        return File(ctx.cacheDir, "update.apk")
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val f = targetFile(uri)
        if (!f.exists()) throw FileNotFoundException("${f.name} not found")
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun getType(uri: Uri): String {
        val name = uri.lastPathSegment?.lowercase() ?: ""
        return when {
            name.endsWith(".json") || name.endsWith(".gpscene") -> "application/json"
            name.endsWith(".zip") -> "application/zip"
            name.endsWith(".wav") -> "audio/wav"
            name.endsWith(".prst") || name.endsWith(".nam") || name.endsWith(".clo") || name.endsWith(".bin") -> "application/octet-stream"
            name.endsWith(".cho") || name.endsWith(".txt") -> "text/plain"
            else -> "application/vnd.android.package-archive"
        }
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor {
        val f = targetFile(uri)
        val cols = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val c = MatrixCursor(cols)
        val displayName = if (uri.pathSegments.firstOrNull() == "exports") f.name else "Live-Stage.apk"
        val row = Array<Any?>(cols.size) { i ->
            when (cols[i]) {
                OpenableColumns.DISPLAY_NAME -> displayName
                OpenableColumns.SIZE -> if (f.exists()) f.length() else 0L
                else -> null
            }
        }
        c.addRow(row)
        return c
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
