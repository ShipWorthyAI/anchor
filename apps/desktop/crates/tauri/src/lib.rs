use tauri::image::Image;
use tauri::tray::TrayIconBuilder;
use tauri::Manager;

/// Hide from the Dock and Cmd+Tab while keeping the tray icon.
///
/// `NSApplication.setActivationPolicy(.accessory)` is ignored while the app is
/// frontmost, so we deactivate first.
#[cfg(target_os = "macos")]
fn resign_to_menubar(app: &tauri::AppHandle) {
    let _ = app.hide();
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
}

/// Prompt for Accessibility before the app becomes a menu bar extra, so the
/// system dialog can appear. Window listing via System Events is empty without
/// this grant — not an error.
#[cfg(target_os = "macos")]
fn prompt_accessibility_if_needed() {
    use core_foundation::base::TCFType;
    use core_foundation::boolean::CFBoolean;
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::string::CFString;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> bool;
    }

    if unsafe { AXIsProcessTrusted() } {
        return;
    }

    let prompt_key = CFString::new("AXTrustedCheckOptionPrompt");
    let options: CFDictionary<CFString, CFBoolean> =
        CFDictionary::from_CFType_pairs(&[(prompt_key, CFBoolean::true_value())]);
    unsafe {
        let _ = AXIsProcessTrustedWithOptions(options.as_concrete_TypeRef());
    }
}

fn menubar_icon() -> tauri::Result<Image<'static>> {
    Image::from_bytes(include_bytes!("../icons/menubar.png"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            #[cfg(target_os = "macos")]
            {
                prompt_accessibility_if_needed();
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            TrayIconBuilder::with_id("anchor-desktop")
                .icon(menubar_icon()?)
                .icon_as_template(true)
                .tooltip("Anchor")
                .build(app)?;

            Ok(())
        })
        .plugin(tauri_plugin_tauribun::init())
        .plugin(tauri_plugin_process::init())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                #[cfg(target_os = "macos")]
                resign_to_menubar(window.app_handle());
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app_handle, event| {
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
