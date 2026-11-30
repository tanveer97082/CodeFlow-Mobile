package com.codegecko.app.ui

import android.content.Context
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ScrollView
import android.widget.TextView
import com.codegecko.app.R

class CopilotPanelView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : LinearLayout(context, attrs) {

    interface Listener {
        fun onClose()
        fun onPromptFocus()
        fun onPromptSubmitted(prompt: String)
        fun onKeepChanges()
        fun onUndoChanges()
    }

    private var listener: Listener? = null
    private lateinit var activityList: LinearLayout
    private lateinit var promptInput: EditText
    private lateinit var activeFileLabel: TextView
    private var session = "Today"
    private var nextSessionNumber = 1
    private val sessionActivities = linkedMapOf(
        "Today" to mutableListOf<Pair<String, String>>(),
        "Archived" to mutableListOf()
    )

    init {
        orientation = VERTICAL
        setBackgroundColor(color(R.color.surface_panel))
        buildPanel()
    }

    fun setListener(panelListener: Listener) {
        listener = panelListener
    }

    fun setActiveFile(fileName: String) {
        activeFileLabel.text = if (fileName.isBlank()) "Workspace · Copilot Agent" else "Workspace · $fileName"
    }

    fun focusPrompt() {
        promptInput.requestFocus()
        promptInput.post {
            val inputMethodManager =
                context.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
            inputMethodManager.showSoftInput(promptInput, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT)
        }
    }

    fun recordActivity(title: String, detail: String) {
        addActivity(title, detail)
    }

    private fun buildPanel() {
        val header = LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(6), dp(6), dp(6))
            setBackgroundColor(color(R.color.oled_black))
        }
        val title = label("Copilot", 14, true).apply {
            layoutParams = LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f)
        }
        val sessionButton = button("$session ▾") { view ->
            PopupMenu(context, view).apply {
                menu.add("New Session")
                menu.add("Today")
                menu.add("Archived")
                setOnMenuItemClickListener { item ->
                    val selected = item.title.toString()
                    session = if (selected == "New Session") {
                        "Session ${nextSessionNumber++}".also { sessionActivities[it] = mutableListOf() }
                    } else {
                        selected
                    }
                    (view as Button).text = "$session ▾"
                    showSessionActivities()
                    if (selected == "New Session") addActivity("New session", "Send a prompt to the active workspace Copilot.")
                    true
                }
                show()
            }
        }
        val closeButton = button("×") { listener?.onClose() }
        header.addView(title)
        header.addView(sessionButton)
        header.addView(closeButton)
        addView(header, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))

        activeFileLabel = label("Workspace · Agent", 10)
        activeFileLabel.setPadding(dp(10), dp(8), dp(10), dp(4))
        addView(activeFileLabel)

        val reviewBar = LinearLayout(context).apply {
            orientation = VERTICAL
            setPadding(dp(10), dp(4), dp(10), dp(8))
        }
        reviewBar.addView(label("Workspace change review", 10))
        val reviewActions = LinearLayout(context).apply { orientation = HORIZONTAL }
        reviewActions.addView(button("Keep") { listener?.onKeepChanges() }, weightedParams())
        reviewActions.addView(button("Undo") { listener?.onUndoChanges() }, weightedParams())
        reviewBar.addView(reviewActions)
        addView(reviewBar)

        val scroll = ScrollView(context).apply {
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f)
            isFillViewport = true
        }
        activityList = LinearLayout(context).apply {
            orientation = VERTICAL
            setPadding(dp(8), dp(4), dp(8), dp(8))
        }
        scroll.addView(activityList)
        addView(scroll)
        addActivity("Workspace agent", "Prompts route to the active Copilot Chat. Live execution steps remain in the workspace.")

        val promptBox = LinearLayout(context).apply {
            orientation = VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setBackgroundColor(color(R.color.oled_black))
        }
        promptInput = EditText(context).apply {
            hint = "Ask Copilot..."
            setTextColor(color(R.color.text_primary))
            setHintTextColor(color(R.color.text_secondary))
            setBackgroundColor(color(R.color.surface_panel))
            minLines = 2
            maxLines = 4
            gravity = Gravity.TOP
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setOnFocusChangeListener { _, focused -> if (focused) listener?.onPromptFocus() }
        }
        promptBox.addView(promptInput, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        val send = button("Send") {
            val text = promptInput.text.toString().trim()
            if (text.isNotEmpty()) {
                listener?.onPromptSubmitted(text)
                promptInput.text?.clear()
            }
        }
        promptBox.addView(send, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        addView(promptBox)
    }

    private fun addActivity(title: String, detail: String) {
        sessionActivities.getOrPut(session) { mutableListOf() }.add(title to detail)
        renderActivity(title, detail)
    }

    private fun showSessionActivities() {
        activityList.removeAllViews()
        val entries = sessionActivities[session].orEmpty()
        if (entries.isEmpty()) {
            val message = if (session == "Archived") "No archived sessions." else "This session is ready for a prompt."
            renderActivity(session, message)
        } else {
            entries.forEach { (title, detail) -> renderActivity(title, detail) }
        }
    }

    private fun renderActivity(title: String, detail: String) {
        val row = LinearLayout(context).apply {
            orientation = VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setBackgroundColor(color(R.color.vscode_surface))
            contentDescription = "$title. $detail"
            isClickable = true
            isFocusable = true
        }
        row.addView(label(title, 11, true))
        row.addView(label(detail, 9))
        row.setOnClickListener {
            val detailView = row.getChildAt(1)
            detailView.visibility = if (detailView.visibility == View.VISIBLE) View.GONE else View.VISIBLE
        }
        activityList.addView(row, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
            bottomMargin = dp(4)
        })
    }

    private fun label(text: String, size: Int, bold: Boolean = false) = TextView(context).apply {
        this.text = text
        textSize = size.toFloat()
        setTextColor(color(R.color.text_primary))
        if (bold) typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }

    private fun button(text: String, action: (View) -> Unit) = Button(context).apply {
        this.text = text
        textSize = 10f
        isAllCaps = false
        setTextColor(color(R.color.text_primary))
        setBackgroundColor(color(R.color.vscode_surface))
        setOnClickListener { view -> action(view) }
    }

    private fun weightedParams() = LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply {
        marginEnd = dp(4)
    }

    private fun color(resource: Int) = resources.getColor(resource, context.theme)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
}
