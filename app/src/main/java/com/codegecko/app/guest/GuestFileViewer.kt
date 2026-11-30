package com.codegecko.app.guest

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.codegecko.app.R
import java.io.ByteArrayOutputStream

class GuestFileViewer : AppCompatActivity() {

    private data class Entry(val id: String, val name: String, val mimeType: String)

    private lateinit var fileList: LinearLayout
    private lateinit var preview: TextView
    private lateinit var location: TextView
    private var treeUri: Uri? = null
    private var currentDocumentId: String? = null
    private val parentDocumentIds = ArrayDeque<String>()

    private val folderPicker = registerForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION
            try {
                contentResolver.takePersistableUriPermission(uri, flags)
                treeUri = uri
                currentDocumentId = DocumentsContract.getTreeDocumentId(uri)
                parentDocumentIds.clear()
                preview.text = "Select a text file to preview it."
                renderFolder()
            } catch (error: SecurityException) {
                Toast.makeText(this, "Folder access was not granted: ${error.localizedMessage}", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildViewer()
        folderPicker.launch(null)
    }

    private fun buildViewer() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(color(R.color.oled_black))
            setPadding(dp(10), dp(8), dp(10), dp(8))
        }
        val toolbar = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            orientation = LinearLayout.HORIZONTAL
        }
        toolbar.addView(button("Up") { navigateUp() })
        toolbar.addView(button("Choose folder") { folderPicker.launch(treeUri) })
        location = TextView(this).apply {
            text = "Guest · local files"
            textSize = 11f
            setTextColor(color(R.color.text_primary))
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
        }
        toolbar.addView(location)
        root.addView(toolbar)

        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(-1, 0, 1f)
        }
        val listScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(-1, 0, 1f)
        }
        fileList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        listScroll.addView(fileList)
        body.addView(listScroll)

        preview = TextView(this).apply {
            text = "Choose a folder to browse files offline."
            textSize = 11f
            typeface = android.graphics.Typeface.MONOSPACE
            setTextColor(color(R.color.text_primary))
            setBackgroundColor(color(R.color.surface_panel))
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setTextIsSelectable(true)
        }
        val previewScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(-1, dp(190))
        }
        previewScroll.addView(preview)
        body.addView(previewScroll)
        root.addView(body)
        setContentView(root)
    }

    private fun renderFolder() {
        val base = treeUri ?: return
        val documentId = currentDocumentId ?: return
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(base, documentId)
        val entries = mutableListOf<Entry>()
        try {
            contentResolver.query(
                childrenUri,
                arrayOf(
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
                ),
                null,
                null,
                "${DocumentsContract.Document.COLUMN_DISPLAY_NAME} COLLATE NOCASE ASC"
            )?.use { cursor ->
                val idColumn = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                val nameColumn = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                val mimeColumn = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE)
                while (cursor.moveToNext()) {
                    entries += Entry(cursor.getString(idColumn), cursor.getString(nameColumn), cursor.getString(mimeColumn))
                }
            }
        } catch (error: Exception) {
            Toast.makeText(this, "Unable to read this folder: ${error.localizedMessage}", Toast.LENGTH_LONG).show()
            return
        }

        entries.sortWith(compareBy<Entry> { it.mimeType != DocumentsContract.Document.MIME_TYPE_DIR }.thenBy { it.name.lowercase() })
        fileList.removeAllViews()
        location.text = entries.firstOrNull()?.name?.let { "Guest · $it" } ?: "Guest · empty folder"
        entries.forEach { entry ->
            fileList.addView(
                button(
                    (if (entry.mimeType == DocumentsContract.Document.MIME_TYPE_DIR) "▸  " else "  ") + entry.name
                ) {
                    if (entry.mimeType == DocumentsContract.Document.MIME_TYPE_DIR) {
                        parentDocumentIds.addLast(documentId)
                        currentDocumentId = entry.id
                        renderFolder()
                    } else {
                        showFile(entry)
                    }
                },
                LinearLayout.LayoutParams(-1, dp(38))
            )
        }
        location.text = "Guest · ${entries.size} items"
    }

    private fun navigateUp() {
        val parent = parentDocumentIds.removeLastOrNull()
        if (parent != null) {
            currentDocumentId = parent
            preview.text = "Select a text file to preview it."
            renderFolder()
        } else if (treeUri == null) {
            finish()
        }
    }

    private fun showFile(entry: Entry) {
        val extension = entry.name.substringAfterLast('.', "").lowercase()
        val textFile = entry.mimeType.startsWith("text/") ||
            extension in setOf("md", "markdown", "txt", "json", "xml", "kt", "kts", "java", "js", "ts", "css", "html", "yml", "yaml", "toml", "gradle", "properties", "sh")
        if (!textFile) {
            Toast.makeText(this, "Preview supports text, Markdown, JSON, XML, and source files.", Toast.LENGTH_SHORT).show()
            return
        }
        val base = treeUri ?: return
        val uri = DocumentsContract.buildDocumentUriUsingTree(base, entry.id)
        try {
            val content = contentResolver.openInputStream(uri)?.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                var total = 0
                while (total < MAX_PREVIEW_BYTES) {
                    val count = input.read(buffer, 0, minOf(buffer.size, MAX_PREVIEW_BYTES - total))
                    if (count < 0) break
                    output.write(buffer, 0, count)
                    total += count
                }
                output.toString(Charsets.UTF_8.name()) + if (total >= MAX_PREVIEW_BYTES) "\n\n[Preview truncated at 1 MiB]" else ""
            } ?: error("No content stream was available.")
            preview.text = "${entry.name}\n\n$content"
        } catch (error: Exception) {
            Toast.makeText(this, "Unable to open ${entry.name}: ${error.localizedMessage}", Toast.LENGTH_LONG).show()
        }
    }

    private fun button(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 10f
        setTextColor(color(R.color.text_primary))
        setBackgroundColor(color(R.color.vscode_surface))
        setOnClickListener { action() }
    }

    private fun color(resource: Int) = resources.getColor(resource, theme)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val MAX_PREVIEW_BYTES = 1024 * 1024
    }
}
