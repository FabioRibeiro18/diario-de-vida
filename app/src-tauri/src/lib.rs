mod cofre;
mod google;
mod ollama;
mod paginas;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

const ARRANQUE_OCULTO: &str = "--oculta";

#[tauri::command]
fn arranque_ativo(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn arranque_definir(app: AppHandle, ativo: bool) -> Result<(), String> {
    let gestor = app.autolaunch();
    if ativo { gestor.enable() } else { gestor.disable() }.map_err(|e| e.to_string())
}

fn mostrar(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        let _ = janela.show();
        let _ = janela.unminimize();
        let _ = janela.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // abrir o programa outra vez mostra a janela em vez de criar outro ícone
        .plugin(tauri_plugin_single_instance::init(|app, _, _| mostrar(app)))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![ARRANQUE_OCULTO]),
        ))
        .invoke_handler(tauri::generate_handler![
            arranque_ativo,
            arranque_definir,
            cofre::financas_ler,
            cofre::financas_guardar,
            ollama::ollama_modelos,
            ollama::ollama_chat,
            paginas::ler_pagina_produto,
            google::google_estado,
            google::google_ligar,
            google::google_desligar,
            google::google_eventos,
            google::google_criar_evento,
            google::google_apagar_evento,
            paginas::ler_cotacao,
            paginas::ler_historico_acao,
            paginas::ler_cambio
        ])
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        // fechar a janela deixa a app junto ao relógio, com os lembretes ativos
        .on_window_event(|janela, evento| {
            if let WindowEvent::CloseRequested { api, .. } = evento {
                api.prevent_close();
                let _ = janela.hide();
            }
        })
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            if std::env::args().any(|a| a == ARRANQUE_OCULTO) {
                if let Some(janela) = app.get_webview_window("main") {
                    let _ = janela.hide();
                }
            }
            let abrir = MenuItem::with_id(app, "abrir", "Abrir", true, None::<&str>)?;
            let sair = MenuItem::with_id(app, "sair", "Sair", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&abrir, &sair])?;
            let mut icone = TrayIconBuilder::new()
                .tooltip("Diário de Vida")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, evento| match evento.id.as_ref() {
                    "abrir" => mostrar(app),
                    "sair" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|icone, evento| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = evento
                    {
                        mostrar(icone.app_handle());
                    }
                });
            if let Some(imagem) = app.default_window_icon() {
                icone = icone.icon(imagem.clone());
            }
            icone.build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
