package com.codegecko.app.guest

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.text.Editable
import android.text.InputType
import android.text.Spannable
import android.text.TextWatcher
import android.text.style.ForegroundColorSpan
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.codegecko.app.R
import java.io.ByteArrayOutputStream

class GuestFileViewer : AppCompatActivity() {

    private data class Entry(
        val uri: Uri,
        val name: String,
        val mimeType: String,
        val documentId: String? = null
    )

    private data class OpenTab(
        val uri: Uri,
        val name: String,
        var text: String,
        var dirty: Boolean = false
    )

    private lateinit var fileList: LinearLayout
    private lateinit var location: TextView
    private lateinit var previewEditor: EditText
    private lateinit var lineNumbers: TextView
    private lateinit var tabStrip: LinearLayout
    private lateinit var saveButton: Button
    private lateinit var searchField: EditText
    private val tabs = mutableListOf<OpenTab>()
    private var activeTab: OpenTab? = null
    private var treeUri: Uri? = null
    private var currentDocumentId: String? = null
    private val parentDocumentIds = ArrayDeque<String>()
    private var updatingEditor = false

    private val folderPicker = registerForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            try {
                persistUriPermission(uri)
                treeUri = uri
                currentDocumentId = DocumentsContract.getTreeDocumentId(uri)
                parentDocumentIds.clear()
                renderFolder()
            } catch (error: SecurityException) {
                showError("Folder access was not granted", error)
            }
        }
    }

    private val documentPicker = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            try {
                persistUriPermission(uri)
                val metadata = queryMetadata(uri)
                openFile(Entry(uri, metadata.first, metadata.second))
            } catch (error: Exception) {
                showError("Unable to open selected file", error)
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
            setPadding(dp(8), dp(6), dp(8), dp(8))
        }
        val toolbar = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            orientation = LinearLayout.HORIZONTAL
        }
        toolbar.addView(button("Up") { navigateUp() })
        toolbar.addView(button("Folder") { folderPicker.launch(treeUri) })
        toolbar.addView(button("Open file") { documentPicker.launch(arrayOf("*/*")) })
        location = TextView(this).apply {
            text = "Guest · local files"
            textSize = 11f
            setTextColor(color(R.color.text_primary))
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
        }
        toolbar.addView(location)
        root.addView(toolbar)

        val searchToolbar = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(4), 0, dp(4))
        }
        searchField = EditText(this).apply {
            hint = "Find in file"
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT
            textSize = 12f
            setTextColor(color(R.color.text_primary))
            setHintTextColor(color(R.color.text_secondary))
            setBackgroundColor(color(R.color.surface_panel))
            setPadding(dp(8), dp(4), dp(8), dp(4))
            layoutParams = LinearLayout.LayoutParams(0, dp(38), 1f)
        }
        searchToolbar.addView(searchField)
        searchToolbar.addView(button("Find") { findInFile() })
        searchToolbar.addView(button("Copy all") { copyAll() })
        saveButton = button("Save") { saveActiveFile() }.apply { isEnabled = false }
        searchToolbar.addView(saveButton)
        root.addView(searchToolbar)

        val tabsScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(color(R.color.surface_panel))
        }
        tabStrip = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(2), dp(2), dp(2), dp(2))
        }
        tabsScroll.addView(tabStrip)
        root.addView(tabsScroll, LinearLayout.LayoutParams(-1, dp(38)))

        val browserScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(-1, 0, 0.8f)
            isFillViewport = true
        }
        fileList = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(4), 0, dp(4))
        }
        browserScroll.addView(fileList)
        root.addView(browserScroll)

        val editorTitle = TextView(this).apply {
            text = "Read and edit local text files"
            textSize = 10f
            setTextColor(color(R.color.text_secondary))
            setPadding(dp(4), dp(4), dp(4), dp(4))
        }
        root.addView(editorTitle)
        val editorScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(-1, 0, 1.2f)
            isFillViewport = true
            setBackgroundColor(color(R.color.surface_panel))
        }
        val editorRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.TOP
        }
        lineNumbers = TextView(this).apply {
            text = "1"
            typeface = Typeface.MONOSPACE
            textSize = 12f
            gravity = Gravity.TOP or Gravity.END
            setTextColor(color(R.color.text_secondary))
            setBackgroundColor(color(R.color.surface_panel))
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        previewEditor = EditText(this).apply {
            hint = "Choose or open a file to view and edit it."
            typeface = Typeface.MONOSPACE
            textSize = 12f
            gravity = Gravity.TOP or Gravity.START
            inputType = InputType.TYPE_CLASS_TEXT or
                InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            setTextColor(Color.parseColor("#F8FAFC"))
            setHintTextColor(color(R.color.text_secondary))
            setBackgroundColor(color(R.color.surface_panel))
            setPadding(dp(4), dp(8), dp(8), dp(8))
            minLines = 10
            layoutParams = LinearLayout.LayoutParams(0, -1, 1f)
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
                override fun afterTextChanged(editable: Editable?) {
                    if (updatingEditor || editable == null) return
                    activeTab?.let {
                        it.text = editable.toString()
                        it.dirty = true
                        renderTabs()
                        saveButton.isEnabled = true
                    }
                    updateLineNumbers(editable)
                    applySyntaxColors(editable)
                }
            })
        }
        editorRow.addView(lineNumbers)
        editorRow.addView(previewEditor)
        editorScroll.addView(editorRow)
        root.addView(editorScroll)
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
                    val id = cursor.getString(idColumn)
                    val name = cursor.getString(nameColumn)
                    val mimeType = cursor.getString(mimeColumn)
                    entries += Entry(
                        DocumentsContract.buildDocumentUriUsingTree(base, id),
                        name,
                        mimeType,
                        id
                    )
                }
            }
        } catch (error: Exception) {
            showError("Unable to read this folder", error)
            return
        }

        entries.sortWith(
            compareBy<Entry> { it.mimeType != DocumentsContract.Document.MIME_TYPE_DIR }
                .thenBy { it.name.lowercase() }
        )
        fileList.removeAllViews()
        location.text = "Guest · ${entries.size} items"
        entries.forEach { entry ->
            fileList.addView(
                button(
                    (if (entry.mimeType == DocumentsContract.Document.MIME_TYPE_DIR) "▸  " else "  ") +
                        entry.name
                ) {
                    if (entry.mimeType == DocumentsContract.Document.MIME_TYPE_DIR) {
                        val id = entry.documentId ?: return@button
                        currentDocumentId?.let(parentDocumentIds::addLast)
                        currentDocumentId = id
                        renderFolder()
                    } else {
                        openFile(entry)
                    }
                },
                LinearLayout.LayoutParams(-1, dp(38))
            )
        }
    }

    private fun navigateUp() {
        val parent = parentDocumentIds.removeLastOrNull()
        if (parent != null) {
            currentDocumentId = parent
            renderFolder()
        } else if (treeUri == null) {
            finish()
        }
    }

    private fun openFile(entry: Entry) {
        val extension = entry.name.substringAfterLast('.', "").lowercase()
        val textFile = entry.mimeType.startsWith("text/") ||
            extension in setOf(
                "md", "markdown", "txt", "json", "xml", "kt", "kts", "java",
                "js", "jsx", "ts", "tsx", "py", "css", "html", "yml", "yaml",
                "toml", "gradle", "properties", "sh"
            )
        if (!textFile) {
            Toast.makeText(this, "This local viewer supports text and source files.", Toast.LENGTH_SHORT).show()
            return
        }
        val existing = tabs.firstOrNull { it.uri == entry.uri }
        if (existing != null) {
            activateTab(existing)
            return
        }
        try {
            val text = contentResolver.openInputStream(entry.uri)?.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                var total = 0
                while (total < MAX_FILE_BYTES) {
                    val count = input.read(buffer, 0, minOf(buffer.size, MAX_FILE_BYTES - total))
                    if (count < 0) break
                    output.write(buffer, 0, count)
                    total += count
                }
                output.toString(Charsets.UTF_8.name()) +
                    if (total >= MAX_FILE_BYTES) "\n\n[File truncated at 2 MiB]" else ""
            } ?: error("No content stream was available.")
            val tab = OpenTab(entry.uri, entry.name, text)
            tabs += tab
            activateTab(tab)
        } catch (error: Exception) {
            showError("Unable to open ${entry.name}", error)
        }
    }

    private fun activateTab(tab: OpenTab) {
        activeTab = tab
        updatingEditor = true
        previewEditor.setText(tab.text)
        updatingEditor = false
        updateLineNumbers(previewEditor.text)
        applySyntaxColors(previewEditor.text)
        saveButton.isEnabled = tab.dirty
        renderTabs()
    }

    private fun renderTabs() {
        tabStrip.removeAllViews()
        tabs.forEach { tab ->
            val tabItem = LinearLayout(this).apply {
                gravity = Gravity.CENTER_VERTICAL
                orientation = LinearLayout.HORIZONTAL
                setPadding(dp(8), 0, dp(4), 0)
                setBackgroundColor(
                    color(if (tab == activeTab) R.color.vscode_surface else R.color.surface_panel)
                )
                setOnClickListener { activateTab(tab) }
            }
            val title = TextView(this).apply {
                text = (if (tab.dirty) "● " else "") + tab.name
                textSize = 11f
                setTextColor(color(R.color.text_primary))
                maxWidth = dp(150)
            }
            val close = TextView(this).apply {
                text = "×"
                textSize = 18f
                setTextColor(color(R.color.text_secondary))
                setPadding(dp(8), 0, dp(4), 0)
                contentDescription = "Close ${tab.name}"
                setOnClickListener {
                    val wasActive = tab == activeTab
                    tabs.remove(tab)
                    if (wasActive) {
                        activeTab = null
                        tabs.lastOrNull()?.let(::activateTab) ?: clearEditor()
                    } else {
                        renderTabs()
                    }
                }
            }
            tabItem.addView(title)
            tabItem.addView(close)
            tabStrip.addView(
                tabItem,
                LinearLayout.LayoutParams(-2, dp(34)).apply { marginEnd = dp(3) }
            )
        }
    }

    private fun clearEditor() {
        updatingEditor = true
        previewEditor.setText("")
        previewEditor.hint = "Choose or open a file to view and edit it."
        updatingEditor = false
        lineNumbers.text = "1"
        saveButton.isEnabled = false
        renderTabs()
    }

    private fun saveActiveFile() {
        val tab = activeTab ?: return
        try {
            contentResolver.openOutputStream(tab.uri, "wt")?.use {
                it.write(tab.text.toByteArray(Charsets.UTF_8))
            } ?: error("No output stream was available.")
            tab.dirty = false
            saveButton.isEnabled = false
            renderTabs()
            Toast.makeText(this, "Saved ${tab.name}", Toast.LENGTH_SHORT).show()
        } catch (error: Exception) {
            showError("Unable to save ${tab.name}", error)
        }
    }

    private fun findInFile() {
        val query = searchField.text.toString()
        val text = previewEditor.text
        if (query.isBlank()) return
        val startAt = previewEditor.selectionEnd.coerceAtLeast(0)
        val found = text.indexOf(query, startAt, ignoreCase = true)
            .takeIf { it >= 0 } ?: text.indexOf(query, ignoreCase = true)
        if (found >= 0) {
            previewEditor.requestFocus()
            previewEditor.setSelection(found, found + query.length)
        } else {
            Toast.makeText(this, "No match found.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun copyAll() {
        val clipboard = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText(activeTab?.name ?: "Guest file", previewEditor.text))
        Toast.makeText(this, "Copied file contents.", Toast.LENGTH_SHORT).show()
    }

    private fun updateLineNumbers(text: CharSequence) {
        val lineCount = text.count { it == '\n' } + 1
        lineNumbers.text = (1..lineCount).joinToString("\n")
    }

    private fun applySyntaxColors(editable: Editable) {
        val extension = activeTab?.name?.substringAfterLast('.', "")?.lowercase().orEmpty()
        val source = editable.toString()
        editable.getSpans(0, editable.length, ForegroundColorSpan::class.java)
            .forEach(editable::removeSpan)
        val rules = buildList {
            add(Regex("\"([^\"\\\\]|\\\\.)*\"|'([^'\\\\]|\\\\.)*'") to "#A5D6A7")
            add(Regex("\\b\\d+(?:\\.\\d+)?\\b") to "#FBBF24")
            if (extension in setOf("kt", "kts", "java", "js", "jsx", "ts", "tsx", "py")) {
                add(
                    Regex("\\b(class|fun|function|return|if|else|when|for|while|const|let|var|val|import|from|as|new|public|private|async|await|def|try|catch)\\b") to "#C084FC"
                )
                add(Regex("//[^\\n]*|#[^\\n]*") to "#8E8E93")
            }
            if (extension == "json") {
                add(Regex("\"[^\"]+\"(?=\\s*:)") to "#38BDF8")
                add(Regex("\\b(true|false|null)\\b") to "#C084FC")
            }
            if (extension == "xml" || extension == "html") {
                add(Regex("</?[^>]+>") to "#C084FC")
                add(Regex("\\b[a-zA-Z-]+(?=\\s*=)") to "#38BDF8")
            }
            if (extension == "md" || extension == "markdown") {
                add(Regex("^#{1,6} .*", RegexOption.MULTILINE) to "#38BDF8")
                add(Regex("`[^`]+`") to "#FBBF24")
                add(Regex("\\*\\*[^*]+\\*\\*") to "#C084FC")
            }
        }
        rules.forEach { (regex, colorHex) ->
            regex.findAll(source).forEach { match ->
                editable.setSpan(
                    ForegroundColorSpan(Color.parseColor(colorHex)),
                    match.range.first,
                    match.range.last + 1,
                    Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }
        }
    }

    private fun queryMetadata(uri: Uri): Pair<String, String> {
        var name = uri.lastPathSegment?.substringAfterLast('/') ?: "Untitled"
        val mimeType = contentResolver.getType(uri) ?: "text/plain"
        contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIndex = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (nameIndex >= 0) name = cursor.getString(nameIndex) ?: name
            }
        }
        return name to mimeType
    }

    private fun persistUriPermission(uri: Uri) {
        try {
            contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            )
        } catch (_: SecurityException) {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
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

    private fun showError(message: String, error: Exception) {
        Toast.makeText(this, "$message: ${error.localizedMessage ?: error.javaClass.simpleName}", Toast.LENGTH_LONG).show()
    }

    private fun color(resource: Int) = resources.getColor(resource, theme)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val MAX_FILE_BYTES = 2 * 1024 * 1024
    }
}
