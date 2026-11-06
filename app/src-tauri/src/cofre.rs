//! Dados das Finanças cifrados no disco, só para a conta do Windows atual (DPAPI).
//!
//! Limite conhecido: o ficheiro não abre noutro computador nem depois de reinstalar
//! o Windows. As associações têm cópia própria e os movimentos voltam a importar-se.

use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn uid_valido(uid: &str) -> bool {
    !uid.is_empty() && uid.len() <= 64 && uid.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn caminho(app: &AppHandle, uid: &str) -> Result<PathBuf, String> {
    if !uid_valido(uid) {
        return Err("Conta inválida.".into());
    }
    let pasta = app.path().app_data_dir().map_err(|e| e.to_string())?.join("financas");
    fs::create_dir_all(&pasta).map_err(|e| e.to_string())?;
    Ok(pasta.join(format!("{uid}.dat")))
}

#[cfg(windows)]
mod dpapi {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::{LocalFree, GetLastError};
    use windows_sys::Win32::Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPT_INTEGER_BLOB};

    // Separa estes dados de outros cifrados pela mesma conta do Windows.
    const ENTROPIA: &[u8] = b"pt.diariodevida.app/financas/v1";

    fn blob(dados: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB { cbData: dados.len() as u32, pbData: dados.as_ptr() as *mut u8 }
    }

    unsafe fn copiar_e_libertar(saida: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        unsafe {
            let copia = std::slice::from_raw_parts(saida.pbData, saida.cbData as usize).to_vec();
            LocalFree(saida.pbData as _);
            copia
        }
    }

    pub fn cifrar(dados: &[u8]) -> Result<Vec<u8>, String> {
        let entrada = blob(dados);
        let entropia = blob(ENTROPIA);
        let mut saida = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        let ok = unsafe { CryptProtectData(&entrada, null(), &entropia, null(), null(), 0, &mut saida) };
        if ok == 0 {
            return Err(format!("Não foi possível cifrar ({}).", unsafe { GetLastError() }));
        }
        Ok(unsafe { copiar_e_libertar(saida) })
    }

    pub fn decifrar(dados: &[u8]) -> Result<Vec<u8>, String> {
        let entrada = blob(dados);
        let entropia = blob(ENTROPIA);
        let mut saida = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        let ok = unsafe { CryptUnprotectData(&entrada, null_mut(), &entropia, null(), null(), 0, &mut saida) };
        if ok == 0 {
            return Err(format!("Não foi possível decifrar ({}).", unsafe { GetLastError() }));
        }
        Ok(unsafe { copiar_e_libertar(saida) })
    }
}

#[cfg(not(windows))]
mod dpapi {
    pub fn cifrar(_: &[u8]) -> Result<Vec<u8>, String> {
        Err("O cofre só existe no Windows.".into())
    }
    pub fn decifrar(_: &[u8]) -> Result<Vec<u8>, String> {
        Err("O cofre só existe no Windows.".into())
    }
}

// Credenciais do Google: noutra pasta, para os comandos da janela não lhes conseguirem chegar.
fn caminho_google(app: &AppHandle, uid: &str) -> Result<PathBuf, String> {
    if !uid_valido(uid) {
        return Err("Conta inválida.".into());
    }
    let pasta = app.path().app_data_dir().map_err(|e| e.to_string())?.join("google");
    fs::create_dir_all(&pasta).map_err(|e| e.to_string())?;
    Ok(pasta.join(format!("{uid}.dat")))
}

pub fn ler_google(app: &AppHandle, uid: &str) -> Result<Option<String>, String> {
    let ficheiro = caminho_google(app, uid)?;
    if !ficheiro.exists() {
        return Ok(None);
    }
    let dados = dpapi::decifrar(&fs::read(&ficheiro).map_err(|e| e.to_string())?)?;
    String::from_utf8(dados).map(Some).map_err(|e| e.to_string())
}

pub fn guardar_google(app: &AppHandle, uid: &str, dados: &str) -> Result<(), String> {
    let ficheiro = caminho_google(app, uid)?;
    let temporario = ficheiro.with_extension("tmp");
    fs::write(&temporario, dpapi::cifrar(dados.as_bytes())?).map_err(|e| e.to_string())?;
    fs::rename(&temporario, &ficheiro).map_err(|e| e.to_string())
}

pub fn apagar_google(app: &AppHandle, uid: &str) -> Result<(), String> {
    let ficheiro = caminho_google(app, uid)?;
    if ficheiro.exists() {
        fs::remove_file(&ficheiro).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn financas_ler(app: AppHandle, uid: String) -> Result<Option<String>, String> {
    let ficheiro = caminho(&app, &uid)?;
    if !ficheiro.exists() {
        return Ok(None);
    }
    let cifrado = fs::read(&ficheiro).map_err(|e| e.to_string())?;
    let dados = dpapi::decifrar(&cifrado)?;
    String::from_utf8(dados).map(Some).map_err(|e| e.to_string())
}

// Escreve primeiro um ficheiro temporário: uma falha a meio não estraga o que já lá estava.
#[tauri::command]
pub fn financas_guardar(app: AppHandle, uid: String, dados: String) -> Result<(), String> {
    let ficheiro = caminho(&app, &uid)?;
    let cifrado = dpapi::cifrar(dados.as_bytes())?;
    let temporario = ficheiro.with_extension("tmp");
    fs::write(&temporario, cifrado).map_err(|e| e.to_string())?;
    fs::rename(&temporario, &ficheiro).map_err(|e| e.to_string())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_aceita_identificadores_de_conta_simples() {
        assert!(uid_valido("712dc1ba-4165-4b95-aac1-2b44c25d8487"));
        for mau in ["", "..", "../outro", "a/b", "a\\b", "a.b", "c:"] {
            assert!(!uid_valido(mau), "{mau}");
        }
        assert!(!uid_valido(&"a".repeat(65)));
    }

    #[cfg(windows)]
    #[test]
    fn cifra_e_decifra_sem_deixar_texto_visivel() {
        let texto = "CONTINENTE 12,50 €".as_bytes();
        let cifrado = dpapi::cifrar(texto).unwrap();
        assert!(!cifrado.windows(texto.len()).any(|w| w == texto));
        assert_eq!(dpapi::decifrar(&cifrado).unwrap(), texto);
    }

    #[cfg(windows)]
    #[test]
    fn recusa_dados_alterados() {
        let mut cifrado = dpapi::cifrar(b"dados").unwrap();
        let meio = cifrado.len() / 2;
        cifrado[meio] ^= 0xFF;
        assert!(dpapi::decifrar(&cifrado).is_err());
        assert!(dpapi::decifrar(b"lixo").is_err());
    }
}
