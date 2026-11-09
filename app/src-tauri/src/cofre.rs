//! Dados das Finanças cifrados no disco, só para a conta do Windows atual (DPAPI).
//!
//! Limite conhecido: o ficheiro não abre noutro computador nem depois de reinstalar
//! o Windows. As associações têm cópia própria e os movimentos voltam a importar-se.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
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

// Sessão da conta: no disco, escrita no momento. O armazenamento do WebView grava com atraso
// e perdia a sessão quando o Windows fechava a app logo depois de entrar.
fn caminho_sessao(app: &AppHandle, chave: &str) -> Result<PathBuf, String> {
    let valida = !chave.is_empty() && chave.len() <= 128 && chave.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');
    if !valida || chave.starts_with('.') {
        return Err("Chave inválida.".into());
    }
    let pasta = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sessao");
    fs::create_dir_all(&pasta).map_err(|e| e.to_string())?;
    Ok(pasta.join(format!("{chave}.dat")))
}

#[tauri::command]
pub fn sessao_ler(app: AppHandle, chave: String) -> Result<Option<String>, String> {
    let Some(cifrado) = ler_se_existir(&caminho_sessao(&app, &chave)?)? else {
        return Ok(None);
    };
    let dados = dpapi::decifrar(&cifrado)?;
    String::from_utf8(dados).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sessao_guardar(app: AppHandle, chave: String, valor: String) -> Result<(), String> {
    let ficheiro = caminho_sessao(&app, &chave)?;
    let temporario = ficheiro.with_extension("tmp");
    fs::write(&temporario, dpapi::cifrar(valor.as_bytes())?).map_err(|e| e.to_string())?;
    fs::rename(&temporario, &ficheiro).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sessao_apagar(app: AppHandle, chave: String) -> Result<(), String> {
    match fs::remove_file(caminho_sessao(&app, &chave)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command]
pub fn financas_ler(app: AppHandle, uid: String) -> Result<Option<String>, String> {
    let ficheiro = caminho(&app, &uid)?;
    let Some(cifrado) = ler_se_existir(&ficheiro)? else {
        return Ok(None);
    };
    let dados = dpapi::decifrar(&cifrado)?;
    String::from_utf8(dados).map(Some).map_err(|e| e.to_string())
}

// Só «não existe» conta como sem dados. `Path::exists` também dá falso quando o ficheiro está
// momentaneamente inacessível, e a app abria vazia, pronta a gravar por cima do que lá estava.
fn ler_se_existir(ficheiro: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(ficheiro) {
        Ok(dados) => Ok(Some(dados)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

const COPIAS_GUARDADAS: usize = 7;

// Antes da primeira gravação de cada dia guarda o ficheiro como estava e mantém os últimos dias.
fn copia_do_dia(ficheiro: &Path, dia: u64) -> Result<(), String> {
    if !ficheiro.exists() {
        return Ok(());
    }
    let nome = ficheiro.file_name().and_then(|n| n.to_str()).ok_or("Nome inválido.")?;
    let prefixo = format!("{nome}.dia-");
    let copia = ficheiro.with_file_name(format!("{prefixo}{dia:010}.bak"));
    if copia.exists() {
        return Ok(());
    }
    fs::copy(ficheiro, &copia).map_err(|e| e.to_string())?;
    let pasta = ficheiro.parent().ok_or("Pasta inválida.")?;
    let mut antigas: Vec<PathBuf> = fs::read_dir(pasta)
        .map_err(|e| e.to_string())?
        .filter_map(|f| f.ok().map(|f| f.path()))
        .filter(|f| {
            let n = f.file_name().and_then(|n| n.to_str()).unwrap_or("");
            n.starts_with(&prefixo) && n.ends_with(".bak")
        })
        .collect();
    antigas.sort();
    let a_apagar = antigas.len().saturating_sub(COPIAS_GUARDADAS);
    for velha in antigas.into_iter().take(a_apagar) {
        let _ = fs::remove_file(velha);
    }
    Ok(())
}

// Escreve primeiro um ficheiro temporário: uma falha a meio não estraga o que já lá estava.
#[tauri::command]
pub fn financas_guardar(app: AppHandle, uid: String, dados: String) -> Result<(), String> {
    let ficheiro = caminho(&app, &uid)?;
    let cifrado = dpapi::cifrar(dados.as_bytes())?;
    let dia = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() / 86_400;
    // sem esta cópia não se grava: é ela que permite voltar atrás de um engano
    copia_do_dia(&ficheiro, dia)?;
    let temporario = ficheiro.with_extension("tmp");
    fs::write(&temporario, cifrado).map_err(|e| e.to_string())?;
    fs::rename(&temporario, &ficheiro).map_err(|e| e.to_string())
}

#[cfg(test)]
mod testes {
    use super::*;

    fn pasta_de_teste(nome: &str) -> PathBuf {
        let pasta = std::env::temp_dir().join(format!("cofre-teste-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        pasta
    }

    #[test]
    fn so_o_ficheiro_inexistente_conta_como_sem_dados() {
        let pasta = pasta_de_teste("ler");
        assert_eq!(ler_se_existir(&pasta.join("nada.dat")), Ok(None));
        fs::write(pasta.join("a.dat"), b"x").unwrap();
        assert_eq!(ler_se_existir(&pasta.join("a.dat")), Ok(Some(b"x".to_vec())));
        // uma pasta no lugar do ficheiro não se lê: tem de dar erro, nunca «sem dados»
        assert!(ler_se_existir(&pasta).is_err());
        fs::remove_dir_all(pasta).unwrap();
    }

    #[test]
    fn guarda_uma_copia_por_dia_e_mantem_as_ultimas() {
        let pasta = pasta_de_teste("copias");
        let f = pasta.join("a.dat");
        copia_do_dia(&f, 1).unwrap();
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 0);
        fs::write(&f, b"manha").unwrap();
        copia_do_dia(&f, 1).unwrap();
        fs::write(&f, b"tarde").unwrap();
        copia_do_dia(&f, 1).unwrap();
        // a cópia do dia fica com o que havia antes da primeira gravação
        assert_eq!(fs::read(pasta.join("a.dat.dia-0000000001.bak")).unwrap(), b"manha");
        for dia in 2..=9 {
            copia_do_dia(&f, dia).unwrap();
        }
        assert!(!pasta.join("a.dat.dia-0000000002.bak").exists());
        assert!(pasta.join("a.dat.dia-0000000003.bak").exists());
        assert!(pasta.join("a.dat.dia-0000000009.bak").exists());
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), COPIAS_GUARDADAS + 1);
        fs::remove_dir_all(pasta).unwrap();
    }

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
