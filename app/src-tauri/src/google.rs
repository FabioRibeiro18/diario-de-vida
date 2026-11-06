//! Ligação ao Google Calendar. Tudo o que envolve credenciais fica aqui: a parte da janela
//! nunca vê o segredo nem os códigos de acesso, que ficam cifrados com a conta do Windows.
//!
//! Autorização segundo o guia do Google para apps de computador: abre o navegador, recebe a
//! resposta num endereço local (127.0.0.1) e usa PKCE e `state`.

use crate::cofre;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const ALCANCE: &str = "https://www.googleapis.com/auth/calendar.events";
const AUTORIZAR: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN: &str = "https://oauth2.googleapis.com/token";
const REVOGAR: &str = "https://oauth2.googleapis.com/revoke";
const EVENTOS: &str = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const ZONA: &str = "Europe/Lisbon";
const ESPERA: Duration = Duration::from_secs(180);

#[derive(Serialize, Deserialize)]
struct Credenciais {
    client_id: String,
    client_secret: String,
    refresh_token: String,
}

fn base64_url(dados: &[u8]) -> String {
    const LETRAS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut fora = String::with_capacity(dados.len() * 4 / 3 + 2);
    for bloco in dados.chunks(3) {
        let n = (bloco[0] as u32) << 16 | (*bloco.get(1).unwrap_or(&0) as u32) << 8 | *bloco.get(2).unwrap_or(&0) as u32;
        fora.push(LETRAS[(n >> 18 & 63) as usize] as char);
        fora.push(LETRAS[(n >> 12 & 63) as usize] as char);
        if bloco.len() > 1 {
            fora.push(LETRAS[(n >> 6 & 63) as usize] as char);
        }
        if bloco.len() > 2 {
            fora.push(LETRAS[(n & 63) as usize] as char);
        }
    }
    fora
}

fn aleatorio() -> Result<String, String> {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(base64_url(&b))
}

fn desafio_pkce(verificador: &str) -> String {
    base64_url(&Sha256::digest(verificador.as_bytes()))
}

fn formulario(pares: &[(&str, &str)]) -> String {
    let mut u = Url::parse("http://x/").expect("endereço fixo");
    u.query_pairs_mut().extend_pairs(pares);
    u.query().unwrap_or("").to_string()
}

fn cliente() -> Result<Client, String> {
    Client::builder().timeout(Duration::from_secs(30)).build().map_err(|e| e.to_string())
}

fn client_id_valido(id: &str) -> bool {
    id.ends_with(".apps.googleusercontent.com") && id.len() < 200 && id.chars().all(|c| c.is_ascii_alphanumeric() || "-._".contains(c))
}

// Lê um pedido do navegador e devolve `code`, se o `state` for o nosso. Outros pedidos ignoram-se.
fn ler_resposta(pedido: &str, estado: &str) -> Option<Result<String, String>> {
    let caminho = pedido.lines().next()?.strip_prefix("GET ")?.split(' ').next()?;
    let url = Url::parse(&format!("http://127.0.0.1{caminho}")).ok()?;
    let valor = |nome: &str| url.query_pairs().find(|(k, _)| k == nome).map(|(_, v)| v.into_owned());
    if valor("state").as_deref() != Some(estado) {
        return None;
    }
    if valor("error").is_some() {
        return Some(Err("A autorização foi recusada.".into()));
    }
    valor("code").map(Ok)
}

fn esperar_codigo(escuta: TcpListener, estado: String) -> Result<String, String> {
    escuta.set_nonblocking(true).map_err(|e| e.to_string())?;
    let fim = Instant::now() + ESPERA;
    while Instant::now() < fim {
        match escuta.accept() {
            Ok((mut ligacao, _)) => {
                let _ = ligacao.set_nonblocking(false);
                let _ = ligacao.set_read_timeout(Some(Duration::from_secs(5)));
                let mut buffer = [0u8; 8192];
                let lidos = ligacao.read(&mut buffer).unwrap_or(0);
                let pedido = String::from_utf8_lossy(&buffer[..lidos]);
                let resultado = ler_resposta(&pedido, &estado);
                let texto = if resultado.is_some() { "Pode fechar esta janela e voltar ao Diario de Vida." } else { "" };
                let _ = write!(ligacao, "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}", texto.len(), texto);
                if let Some(r) = resultado {
                    return r;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(100)),
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("O tempo para autorizar terminou. Tenta de novo.".into())
}

#[tauri::command]
pub async fn google_ligar(app: AppHandle, uid: String, client_id: String, client_secret: String) -> Result<(), String> {
    let client_id = client_id.trim().to_string();
    let client_secret = client_secret.trim().to_string();
    if !client_id_valido(&client_id) {
        return Err("O ID do cliente deve terminar em .apps.googleusercontent.com.".into());
    }
    if client_secret.is_empty() || client_secret.len() > 200 {
        return Err("Falta o segredo do cliente.".into());
    }
    let verificador = aleatorio()?;
    let estado = aleatorio()?;
    let escuta = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let redirecionar = format!("http://127.0.0.1:{}", escuta.local_addr().map_err(|e| e.to_string())?.port());
    let mut url = Url::parse(AUTORIZAR).map_err(|e| e.to_string())?;
    url.query_pairs_mut().extend_pairs(&[
        ("client_id", client_id.as_str()),
        ("redirect_uri", redirecionar.as_str()),
        ("response_type", "code"),
        ("scope", ALCANCE),
        ("state", estado.as_str()),
        ("code_challenge", desafio_pkce(&verificador).as_str()),
        ("code_challenge_method", "S256"),
        ("access_type", "offline"),
        ("prompt", "consent"),
    ]);
    app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string())?;

    let estado2 = estado.clone();
    let codigo = tauri::async_runtime::spawn_blocking(move || esperar_codigo(escuta, estado2)).await.map_err(|e| e.to_string())??;

    let corpo = formulario(&[
        ("client_id", &client_id),
        ("client_secret", &client_secret),
        ("code", &codigo),
        ("code_verifier", &verificador),
        ("grant_type", "authorization_code"),
        ("redirect_uri", &redirecionar),
    ]);
    let resposta = cliente()?
        .post(TOKEN)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(corpo)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let estado_http = resposta.status();
    let dados: Value = serde_json::from_str(&resposta.text().await.map_err(|e| e.to_string())?).unwrap_or(Value::Null);
    if !estado_http.is_success() {
        // só o tipo de erro: a resposta nunca deve ir parar a mensagens com credenciais
        return Err(format!("O Google recusou a ligação ({}). Confirma o ID e o segredo.", dados["error"].as_str().unwrap_or("erro")));
    }
    let refresh_token = dados["refresh_token"].as_str().ok_or("O Google não devolveu acesso permanente. Tenta de novo.")?.to_string();
    let texto = serde_json::to_string(&Credenciais { client_id, client_secret, refresh_token }).map_err(|e| e.to_string())?;
    cofre::guardar_google(&app, &uid, &texto)
}

fn ler_credenciais(app: &AppHandle, uid: &str) -> Result<Credenciais, String> {
    let texto = cofre::ler_google(app, uid)?.ok_or("O Google Calendar não está ligado.")?;
    serde_json::from_str(&texto).map_err(|e| e.to_string())
}

async fn codigo_de_acesso(c: &Credenciais) -> Result<String, String> {
    let corpo = formulario(&[
        ("client_id", &c.client_id),
        ("client_secret", &c.client_secret),
        ("refresh_token", &c.refresh_token),
        ("grant_type", "refresh_token"),
    ]);
    let r = cliente()?
        .post(TOKEN)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(corpo)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let estado = r.status();
    let dados: Value = serde_json::from_str(&r.text().await.map_err(|e| e.to_string())?).unwrap_or(Value::Null);
    if !estado.is_success() {
        return Err(if dados["error"] == "invalid_grant" {
            "A ligação ao Google expirou. Liga de novo.".to_string()
        } else {
            format!("O Google respondeu {estado}.")
        });
    }
    dados["access_token"].as_str().map(str::to_string).ok_or_else(|| "Resposta inesperada do Google.".to_string())
}

#[tauri::command]
pub fn google_estado(app: AppHandle, uid: String) -> Result<bool, String> {
    Ok(cofre::ler_google(&app, &uid)?.is_some())
}

#[tauri::command]
pub async fn google_desligar(app: AppHandle, uid: String) -> Result<(), String> {
    if let Ok(c) = ler_credenciais(&app, &uid) {
        // retira também a autorização do lado do Google; se falhar, apaga-se na mesma aqui
        let _ = cliente()?
            .post(REVOGAR)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(formulario(&[("token", &c.refresh_token)]))
            .send()
            .await;
    }
    cofre::apagar_google(&app, &uid)
}

fn data_valida(d: &str) -> bool {
    let b = d.as_bytes();
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

#[tauri::command]
pub async fn google_eventos(app: AppHandle, uid: String, de: String, ate: String) -> Result<String, String> {
    if !data_valida(&de) || !data_valida(&ate) {
        return Err("Datas inválidas.".into());
    }
    let c = ler_credenciais(&app, &uid)?;
    let acesso = codigo_de_acesso(&c).await?;
    let mut url = Url::parse(EVENTOS).map_err(|e| e.to_string())?;
    url.query_pairs_mut().extend_pairs(&[
        ("timeMin", format!("{de}T00:00:00Z").as_str()),
        ("timeMax", format!("{ate}T23:59:59Z").as_str()),
        ("singleEvents", "true"),
        ("orderBy", "startTime"),
        ("maxResults", "100"),
        ("timeZone", ZONA),
        ("fields", "items(id,status,summary,description,start,end)"),
    ]);
    let r = cliente()?.get(url).bearer_auth(&acesso).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        return Err(format!("O Google Calendar respondeu {}.", r.status()));
    }
    r.text().await.map_err(|e| e.to_string())
}

fn corpo_evento(titulo: &str, inicio: &str, fim: &str, detalhes: &str) -> Value {
    json!({
        "summary": titulo,
        "description": detalhes,
        "start": { "dateTime": format!("{inicio}:00"), "timeZone": ZONA },
        "end": { "dateTime": format!("{fim}:00"), "timeZone": ZONA },
    })
}

fn momento_valido(m: &str) -> bool {
    m.len() == 16 && data_valida(&m[..10]) && m.as_bytes()[10] == b'T' && m.as_bytes()[13] == b':' && m[11..13].chars().all(|c| c.is_ascii_digit()) && m[14..16].chars().all(|c| c.is_ascii_digit())
}

#[tauri::command]
pub async fn google_criar_evento(app: AppHandle, uid: String, titulo: String, inicio: String, fim: String, detalhes: String) -> Result<String, String> {
    if !momento_valido(&inicio) || !momento_valido(&fim) || titulo.trim().is_empty() {
        return Err("Evento inválido.".into());
    }
    let c = ler_credenciais(&app, &uid)?;
    let acesso = codigo_de_acesso(&c).await?;
    let r = cliente()?
        .post(EVENTOS)
        .bearer_auth(&acesso)
        .header("Content-Type", "application/json")
        .body(corpo_evento(&titulo, &inicio, &fim, &detalhes).to_string())
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        return Err(format!("O Google Calendar respondeu {}.", r.status()));
    }
    let dados: Value = serde_json::from_str(&r.text().await.map_err(|e| e.to_string())?).unwrap_or(Value::Null);
    Ok(dados["id"].as_str().unwrap_or("").to_string())
}

fn id_valido(id: &str) -> bool {
    !id.is_empty() && id.len() <= 1024 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

#[tauri::command]
pub async fn google_apagar_evento(app: AppHandle, uid: String, id: String) -> Result<(), String> {
    if !id_valido(&id) {
        return Err("Evento inválido.".into());
    }
    let c = ler_credenciais(&app, &uid)?;
    let acesso = codigo_de_acesso(&c).await?;
    let r = cliente()?.delete(format!("{EVENTOS}/{id}")).bearer_auth(&acesso).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        return Err(format!("O Google Calendar respondeu {}.", r.status()));
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn pkce_segue_o_exemplo_do_rfc_7636() {
        assert_eq!(desafio_pkce("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        assert_eq!(base64_url(b"f"), "Zg");
        assert_eq!(base64_url(b"fo"), "Zm8");
        assert_eq!(base64_url(b"foo"), "Zm9v");
    }

    #[test]
    fn so_aceita_a_resposta_com_o_nosso_estado() {
        let ok = "GET /?state=abc&code=4%2F0A&scope=x HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(ler_resposta(ok, "abc"), Some(Ok("4/0A".to_string())));
        assert_eq!(ler_resposta(ok, "outro"), None);
        assert_eq!(ler_resposta("GET /favicon.ico HTTP/1.1\r\n\r\n", "abc"), None);
        assert_eq!(ler_resposta("POST /?state=abc&code=1 HTTP/1.1\r\n\r\n", "abc"), None);
        assert!(matches!(ler_resposta("GET /?state=abc&error=access_denied HTTP/1.1\r\n\r\n", "abc"), Some(Err(_))));
    }

    #[test]
    fn valida_o_que_vem_da_janela() {
        assert!(client_id_valido("123-abc.apps.googleusercontent.com"));
        assert!(!client_id_valido("123-abc.exemplo.com"));
        assert!(!client_id_valido("a b.apps.googleusercontent.com"));
        assert!(data_valida("2026-11-06"));
        assert!(!data_valida("2026/11/06"));
        assert!(!data_valida("2026-11-06&x=1"));
        assert!(momento_valido("2026-11-06T09:30"));
        assert!(!momento_valido("2026-11-06 09:30"));
        assert!(id_valido("abc_123"));
        assert!(!id_valido("../outro"));
        assert!(!id_valido(""));
    }

    #[test]
    fn evento_usa_a_hora_de_lisboa() {
        let e = corpo_evento("Consulta", "2026-11-06T09:30", "2026-11-06T10:00", "Notas");
        assert_eq!(e["start"]["dateTime"], "2026-11-06T09:30:00");
        assert_eq!(e["start"]["timeZone"], "Europe/Lisbon");
        assert_eq!(e["summary"], "Consulta");
    }
}
