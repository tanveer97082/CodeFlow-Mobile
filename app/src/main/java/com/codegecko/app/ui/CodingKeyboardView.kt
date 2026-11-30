package com.codegecko.app.ui

import android.content.Context
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.AttributeSet
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.codegecko.app.R
import com.codegecko.app.databinding.ViewCodingToolbarBinding
import com.codegecko.app.gecko.JsInjector

open class CodingKeyboardView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    interface ToolbarListener {
        fun onKeyDispatched(payload: JsInjector.KeyPayload)
        fun onClipboardPaste()
        fun onToolbarAction(action: String)
        fun onKeyboardModeChanged(useSystemKeyboard: Boolean)
        fun onHideKeyboard()
    }

    private enum class ModifierState { OFF, ARMED, LOCKED }

    private val binding = ViewCodingToolbarBinding.inflate(LayoutInflater.from(context), this, true)
    private var listener: ToolbarListener? = null
    private var ctrlState = ModifierState.OFF
    private var altState = ModifierState.OFF
    private var shiftState = ModifierState.OFF
    private val lastModifierTapAt = mutableMapOf<String, Long>()
    private var symbolsMode = 0
    private var ctrlButton: TextView? = null
    private var altButton: TextView? = null
    private var shiftButton: TextView? = null
    private val repeatHandler = Handler(Looper.getMainLooper())

    init {
        buildControlRow()
        buildKeyboard()
    }

    fun setListener(toolbarListener: ToolbarListener) {
        listener = toolbarListener
    }

    fun setKeyboardMode(useSystemKeyboard: Boolean) {
        binding.keyboardRows.visibility = if (useSystemKeyboard) View.GONE else View.VISIBLE
        binding.btnKeyboardMode.text = if (useSystemKeyboard) "⌨ Code" else "⌨ Sys"
    }

    override fun onDetachedFromWindow() {
        repeatHandler.removeCallbacksAndMessages(null)
        super.onDetachedFromWindow()
    }

    private fun buildControlRow() {
        val row = binding.rowControls
        row.removeAllViews()

        addControl(row, "Layouts ▾") { showActionMenu("Layouts", layoutActions) }
        addControl(row, "Terminal ▾") { showActionMenu("Terminal", terminalActions) }
        addControl(row, "Copilot") { listener?.onToolbarAction("copilot-toggle") }
        addDivider(row)
        addControl(row, "Cut") { emitShortcut("x", "KeyX", 88, ctrl = true) }
        addControl(row, "Copy") { emitShortcut("c", "KeyC", 67, ctrl = true) }
        addControl(row, "Paste") { pasteFromClipboard() }
        addControl(row, "Undo") { emitShortcut("z", "KeyZ", 90, ctrl = true) }
        addControl(row, "Redo") { emitShortcut("y", "KeyY", 89, ctrl = true) }
        addControl(row, "Palette") {
            emitShortcut("P", "KeyP", 80, ctrl = true, shift = true)
        }
        addDivider(row)
        ctrlButton = addModifierKey(row, "Ctrl") {
            ctrlState = toggleModifier("ctrl", ctrlState)
            refreshModifierVisuals()
        }
        altButton = addModifierKey(row, "Alt") {
            altState = toggleModifier("alt", altState)
            refreshModifierVisuals()
        }
        addControl(row, "Esc") { dispatchWithModifiers("Escape", "Escape", 27) }
        addControl(row, "Tab") { dispatchWithModifiers("Tab", "Tab", 9) }
        listOf("ArrowLeft" to "←", "ArrowUp" to "↑", "ArrowDown" to "↓", "ArrowRight" to "→")
            .forEach { (key, label) ->
                addControl(row, label) {
                    dispatchWithModifiers(key, key, when (key) {
                        "ArrowLeft" -> 37
                        "ArrowUp" -> 38
                        "ArrowDown" -> 40
                        else -> 39
                    })
                }
            }
        binding.btnKeyboardMode.setOnClickListener {
            val useSystem = binding.keyboardRows.visibility == View.VISIBLE
            setKeyboardMode(useSystem)
            listener?.onKeyboardModeChanged(useSystem)
        }
        binding.btnHideKeyboard.setOnClickListener {
            listener?.onHideKeyboard()
        }
    }

    private fun buildKeyboard() {
        val digitRow = binding.rowDigits
        digitRow.removeAllViews()
        "1234567890".forEachIndexed { index, digit ->
            val label = if (symbolsMode == 0) digit.toString() else "!@#$%^&*()".substring(index, index + 1)
            addKeyCap(digitRow, label, compact = true, weight = 1f,
                onLongClick = { dispatchWithModifiers("!@#$%^&*()".substring(index, index + 1), "Digit$digit", digit.code, shiftOverride = true) }) {
                dispatchWithModifiers(label, "Digit$digit", digit.code, shiftOverride = symbolsMode != 0)
            }
        }
        addRepeatingKeyCap(digitRow, "⌫", weight = 1f) {
            dispatchWithModifiers("Backspace", "Backspace", 8)
        }

        binding.rowTop.removeAllViews()
        "qwertyuiop".forEach { addCharacterKey(binding.rowTop, it.toString()) }

        binding.rowMiddle.removeAllViews()
        "asdfghjkl".forEach { addCharacterKey(binding.rowMiddle, it.toString()) }
        addKeyCap(binding.rowMiddle, "↵", compact = true, weight = 1f) {
            dispatchWithModifiers("Enter", "Enter", 13)
        }

        binding.rowCode.removeAllViews()
        shiftButton = addModifierKey(binding.rowCode, "⇧") {
            shiftState = toggleModifier("shift", shiftState)
            refreshModifierVisuals()
        }
        "zxcvbnm".forEach { addCharacterKey(binding.rowCode, it.toString()) }
        listOf("{", "}", ";").forEach { addCharacterKey(binding.rowCode, it) }

        binding.rowBottom.removeAllViews()
        addKeyCap(binding.rowBottom, if (symbolsMode == 0) "123/Sym" else "Sym/123", compact = true, weight = 1.2f, accentText = true) {
            symbolsMode = 1 - symbolsMode
            buildKeyboard()
        }
        addCharacterKey(binding.rowBottom, "(")
        addCharacterKey(binding.rowBottom, ")")
        addKeyCap(binding.rowBottom, "Space", compact = true, weight = 3f) {
            dispatchWithModifiers(" ", "Space", 32)
        }
        addCharacterKey(binding.rowBottom, "/")
        addCharacterKey(binding.rowBottom, ".")
        addKeyCap(binding.rowBottom, "⌄", compact = true, weight = 1f) {
            listener?.onHideKeyboard()
        }
        refreshModifierVisuals()
    }

    private val layoutActions = listOf(
        "Single Editor (Full Code)" to "layout-single",
        "Split Editor Right · Ctrl+Backslash" to "layout-split-right",
        "Split Editor Down · Ctrl+K, Ctrl+Backslash" to "layout-split-down",
        "Grid / 2x2 Layout" to "layout-grid",
        "Toggle Explorer / Sidebar · Ctrl+B" to "layout-sidebar",
        "Focus Partition 1 · Ctrl+1" to "layout-focus-1",
        "Focus Partition 2 · Ctrl+2" to "layout-focus-2",
        "Focus Partition 3 · Ctrl+3" to "layout-focus-3",
        "Close Active Partition · Ctrl+W" to "layout-close"
    )

    private val terminalActions = listOf(
        "Toggle Terminal Panel · Ctrl+Backquote" to "terminal-toggle",
        "New Terminal · Ctrl+Shift+Backquote" to "terminal-new",
        "Split Terminal · Ctrl+Shift+5" to "terminal-split",
        "Maximize / Restore Panel" to "terminal-maximize",
        "Next Terminal Instance · Ctrl+PageDown" to "terminal-next",
        "Previous Terminal Instance · Ctrl+PageUp" to "terminal-previous",
        "Choose bash / zsh / pwsh Profile" to "terminal-profile"
    )

    private fun showActionMenu(title: String, actions: List<Pair<String, String>>) {
        AlertDialog.Builder(context)
            .setTitle(title)
            .setItems(actions.map { it.first }.toTypedArray()) { _, index ->
                listener?.onToolbarAction(actions[index].second)
                releaseArmedModifiers()
            }
            .show()
    }

    private fun addControl(parent: LinearLayout, label: String, onClick: () -> Unit) {
        val view = addKeyCap(parent, label, compact = true, onClick = onClick)
        view.textSize = 11f
        view.setTextColor(toolbarColor(label))
        view.setBackground(keyBackground(toolbarColor(label)))
        view.setPadding(dp(10), dp(6), dp(10), dp(6))
        view.minHeight = dp(36)
    }

    private fun addDivider(parent: LinearLayout) {
        val divider = View(context).apply {
            setBackgroundColor(Color.parseColor("#3F3F46"))
        }
        val dp = resources.displayMetrics.density
        parent.addView(
            divider,
            LinearLayout.LayoutParams(dp(1), dp(22)).apply {
                marginStart = dp(5)
                marginEnd = dp(5)
            }
        )
    }

    private fun toolbarColor(label: String): Int = when {
        label == "Layouts ▾" || label == "Terminal ▾" || label == "Copilot" ->
            Color.parseColor("#F8FAFC")
        label == "Ctrl" || label == "Alt" || label == "Esc" || label == "Tab" ->
            Color.parseColor("#38BDF8")
        label.startsWith("Arrow") || label in listOf("←", "↑", "↓", "→") ->
            Color.parseColor("#2DD4BF")
        else -> Color.parseColor("#C084FC")
    }

    private fun keyTextColor(label: String): Int = when {
        label == "↵" -> Color.parseColor("#34D399")
        label == "⌫" -> Color.parseColor("#FB7185")
        label in listOf("{", "}", "[", "]", "(", ")", ";", "/", "<", ">", "=", ".", "123/Sym", "Sym/123") ->
            if (label in listOf(";", "/", ".", "123/Sym", "Sym/123")) {
                Color.parseColor("#FBBF24")
            } else {
                Color.parseColor("#C084FC")
            }
        label == "⇧" || label == "Shift" || label == "Ctrl" || label == "Alt" || label == "Esc" || label == "Tab" ->
            Color.parseColor("#38BDF8")
        label in listOf("←", "↑", "↓", "→") -> Color.parseColor("#2DD4BF")
        else -> Color.parseColor("#F8FAFC")
    }

    private fun keyBackground(strokeColor: Int, active: Boolean = false): GradientDrawable =
        GradientDrawable().apply {
            setColor(if (active) Color.parseColor("#12334A") else Color.parseColor("#18181B"))
            cornerRadius = dp(6).toFloat()
            setStroke(dp(if (active) 1.5f else 1f), strokeColor)
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    private fun semanticStroke(label: String): Int = keyTextColor(label)

    private fun setKeyBackground(view: TextView, label: String, active: Boolean = false) {
        view.background = keyBackground(semanticStroke(label), active)
    }

    private fun addCharacterKey(parent: LinearLayout, rawKey: String) {
        val (code, keyCode) = when (rawKey) {
            "[" -> "BracketLeft" to 219
            "]" -> "BracketRight" to 221
            "{" -> "BracketLeft" to 219
            "}" -> "BracketRight" to 221
            "(" -> "Digit9" to 57
            ")" -> "Digit0" to 48
            ";" -> "Semicolon" to 186
            ":" -> "Semicolon" to 186
            "'" -> "Quote" to 222
            34.toChar().toString() -> "Quote" to 222
            "/" -> "Slash" to 191
            92.toChar().toString() -> "Backslash" to 220
            "<" -> "Comma" to 188
            ">" -> "Period" to 190
            "." -> "Period" to 190
            "-" -> "Minus" to 189
            "_" -> "Minus" to 189
            "=" -> "Equal" to 187
            "+" -> "Equal" to 187
            "|" -> "Backslash" to 220
            "~" -> "Backquote" to 192
            else -> "Key${rawKey.uppercase()}" to rawKey.first().uppercaseChar().code
        }
        addKeyCap(parent, rawKey, compact = true, weight = 1f) {
            val shifted = shiftState != ModifierState.OFF
            val key = if (rawKey.length == 1 && rawKey[0].isLetter() && shifted) rawKey.uppercase() else rawKey
            val punctuationNeedsShift = rawKey in listOf(
                "{", "}", "(", ")", ":", 34.toChar().toString(), "<", ">", "_", "+", "|", "~"
            )
            dispatchWithModifiers(key, code, keyCode, shiftOverride = punctuationNeedsShift)
        }
    }

    private fun addModifierKey(parent: LinearLayout, label: String, onClick: () -> Unit): TextView =
        addKeyCap(parent, label, compact = true, weight = 1f, onClick = onClick)

    private fun toggleModifier(name: String, state: ModifierState): ModifierState {
        val now = SystemClock.elapsedRealtime()
        val previousTap = lastModifierTapAt.put(name, now) ?: 0L
        return when {
            state == ModifierState.LOCKED -> ModifierState.OFF
            state == ModifierState.ARMED && now - previousTap <= 350L -> ModifierState.LOCKED
            else -> ModifierState.ARMED
        }
    }

    private fun dispatchWithModifiers(
        key: String,
        code: String,
        keyCode: Int,
        shiftOverride: Boolean = false
    ) {
        val ctrl = ctrlState != ModifierState.OFF
        val alt = altState != ModifierState.OFF
        val shift = shiftOverride || shiftState != ModifierState.OFF
        if (ctrl && key.equals("v", ignoreCase = true)) {
            pasteFromClipboard()
            return
        }
        val payload = JsInjector.KeyPayload(
            key = key,
            code = code,
            keyCode = keyCode,
            ctrlKey = ctrl,
            altKey = alt,
            shiftKey = shift
        )
        listener?.onKeyDispatched(payload)

        releaseArmedModifiers()
    }

    private fun releaseArmedModifiers() {
        if (ctrlState == ModifierState.ARMED) ctrlState = ModifierState.OFF
        if (altState == ModifierState.ARMED) altState = ModifierState.OFF
        if (shiftState == ModifierState.ARMED) shiftState = ModifierState.OFF
        refreshModifierVisuals()
    }

    private fun emitShortcut(
        key: String,
        code: String,
        keyCode: Int,
        ctrl: Boolean = false,
        alt: Boolean = false,
        shift: Boolean = false
    ) {
        listener?.onKeyDispatched(
            JsInjector.KeyPayload(
                key = key,
                code = code,
                keyCode = keyCode,
                ctrlKey = ctrl,
                altKey = alt,
                shiftKey = shift
            )
        )
        releaseArmedModifiers()
    }

    private fun pasteFromClipboard() {
        listener?.onClipboardPaste()
        releaseArmedModifiers()
    }

    private fun refreshModifierVisuals() {
        applyModifierStyle(ctrlButton, "Ctrl", ctrlState)
        applyModifierStyle(altButton, "Alt", altState)
        applyModifierStyle(shiftButton, "Shift", shiftState)
    }

    private fun applyModifierStyle(view: TextView?, baseLabel: String, state: ModifierState) {
        if (view == null) return
        when (state) {
            ModifierState.OFF -> {
                view.text = baseLabel
                setKeyBackground(view, baseLabel)
                view.setTextColor(keyTextColor(baseLabel))
            }
            ModifierState.ARMED -> {
                view.text = baseLabel
                setKeyBackground(view, baseLabel, active = true)
                view.setTextColor(Color.parseColor("#38BDF8"))
            }
            ModifierState.LOCKED -> {
                view.text = "$baseLabel*"
                setKeyBackground(view, baseLabel, active = true)
                view.setTextColor(Color.parseColor("#38BDF8"))
            }
        }
    }

    private fun addKeyCap(
        parent: LinearLayout,
        label: String,
        accentText: Boolean = false,
        compact: Boolean = false,
        wide: Boolean = false,
        weight: Float = 0f,
        onLongClick: (() -> Unit)? = null,
        onClick: () -> Unit
    ): TextView {
        val dp = resources.displayMetrics.density
        val tv = TextView(context).apply {
            text = label
            textSize = if (compact) 11f else 12f
            typeface = Typeface.MONOSPACE
            setTextColor(
                if (accentText) Color.parseColor("#38BDF8") else keyTextColor(label)
            )
            background = keyBackground(keyTextColor(label))
            minWidth = if (weight > 0f) 0 else ((if (wide) 92 else if (compact) 29 else 40) * dp).toInt()
            minHeight = (36 * dp).toInt()
            gravity = android.view.Gravity.CENTER
            setPadding((if (compact) 3 else 10) * dp.toInt(), (5 * dp).toInt(), (if (compact) 3 else 10) * dp.toInt(), (5 * dp).toInt())
            isClickable = true
            isFocusable = false
            setOnClickListener {
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onClick()
            }
            if (onLongClick != null) {
                setOnLongClickListener {
                    performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                    onLongClick()
                    true
                }
            }
        }

        val lp = LinearLayout.LayoutParams(
            if (weight > 0f) 0 else LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            this.weight = weight
            marginEnd = (3 * dp).toInt()
            bottomMargin = (3 * dp).toInt()
        }
        parent.addView(tv, lp)
        return tv
    }

    private fun addRepeatingKeyCap(parent: LinearLayout, label: String, weight: Float = 0f, action: () -> Unit) {
        val key = addKeyCap(parent, label, compact = true, weight = weight) { }
        var repeatStarted = false
        val repeat = object : Runnable {
            override fun run() {
                repeatStarted = true
                action()
                repeatHandler.postDelayed(this, 70)
            }
        }
        key.setOnTouchListener { view, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    repeatStarted = false
                    repeatHandler.postDelayed(repeat, 400)
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    repeatHandler.removeCallbacks(repeat)
                    if (event.actionMasked == MotionEvent.ACTION_UP && !repeatStarted) action()
                    true
                }
                else -> true
            }
        }
    }
}
