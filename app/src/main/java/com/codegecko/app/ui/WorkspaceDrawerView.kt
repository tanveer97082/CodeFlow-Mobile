package com.codegecko.app.ui

import androidx.core.view.isVisible
import com.codegecko.app.databinding.DrawerProfilesBinding

class WorkspaceDrawerView(private val binding: DrawerProfilesBinding) {

    fun bindSections(onGuestMode: () -> Unit) {
        binding.scaleControlContent.isVisible = true
        binding.headerRepoPicker.setOnClickListener {
            binding.repoPickerContent.isVisible = !binding.repoPickerContent.isVisible
        }
        binding.headerUiScale.setOnClickListener {
            binding.scaleControlContent.isVisible = !binding.scaleControlContent.isVisible
        }
        binding.headerContainers.setOnClickListener {
            binding.containerProfilesSection.isVisible = !binding.containerProfilesSection.isVisible
        }
        binding.btnGuestMode.setOnClickListener { onGuestMode() }
    }

    fun setGuestModeEnabled(enabled: Boolean) {
        binding.btnGuestMode.text = if (enabled) "Exit Guest Mode" else "Guest Mode · Browse local files"
        binding.btnGuestMode.isSelected = enabled
    }
}
