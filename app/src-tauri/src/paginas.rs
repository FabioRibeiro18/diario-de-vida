//! Leitura da página de um produto escolhido pela pessoa, uma vez por mês.
//!
//! Sai daqui porque a janela não pode ler páginas de outros sites. Só aceita
//! endereços públicos em https e devolve o texto para a app o tratar como dados.

use reqwest::{redirect::Policy, Url};
use std::time::Duration;

const MAX_BYTES: usize = 6 * 1024 * 1024;

fn endereco_permitido(url: &Url) -> bool {
    if url.scheme() != "https" || url.port().is_some() {
        return false;
    }
    // domain() é None quando o endereço é um IP
    let Some(dominio) = url.domain() else {
        return false;
    };
    let dominio = dominio.to_ascii_lowercase();
    dominio.contains('.')
        && !dominio.ends_with(".local")
        && !dominio.ends_with(".internal")
        && !dominio.ends_with(".localhost")
        && !dominio.split('.').any(|parte| parte == "amazon")
}

// Só letras, números, ponto e hífen, seguidos da bolsa: nada mais chega ao endereço
fn simbolo_valido(simbolo: &str) -> bool {
    let Some((ticker, bolsa)) = simbolo.split_once(':') else {
        return false;
    };
    (1..=12).contains(&ticker.len())
        && (2..=14).contains(&bolsa.len())
        && ticker
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '.' || c == '-')
        && bolsa.chars().all(|c| c.is_ascii_uppercase())
}

#[tauri::command]
pub async fn ler_cotacao(simbolo: String) -> Result<String, String> {
    if !simbolo_valido(&simbolo) {
        return Err("Símbolo inválido.".into());
    }
    let url = Url::parse(&format!("https://www.google.com/finance/quote/{simbolo}"))
        .map_err(|_| "Símbolo inválido.".to_string())?;
    ler(url, "en").await
}

// Tabela mensal de preços de uma ação. O símbolo só tem letras, números, ponto e hífen.
#[tauri::command]
pub async fn ler_historico_acao(simbolo: String) -> Result<String, String> {
    let valido = (1..=14).contains(&simbolo.len())
        && simbolo
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '.' || c == '-');
    if !valido {
        return Err("Símbolo inválido.".into());
    }
    let url = Url::parse(&format!("https://www.digrin.com/stocks/detail/{simbolo}/price"))
        .map_err(|_| "Símbolo inválido.".to_string())?;
    ler(url, "en").await
}

#[tauri::command]
pub async fn ler_cambio() -> Result<String, String> {
    let url = Url::parse("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")
        .map_err(|e| e.to_string())?;
    ler(url, "en").await
}

#[tauri::command]
pub async fn ler_pagina_produto(url: String) -> Result<String, String> {
    let url = Url::parse(&url).map_err(|_| "Endereço inválido.".to_string())?;
    if !endereco_permitido(&url) {
        return Err("Este endereço não é permitido.".into());
    }
    ler(url, "pt-PT").await
}

async fn ler(url: Url, lingua: &str) -> Result<String, String> {
    let cliente = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("Mozilla/5.0 DiarioDeVida/0.1")
        .redirect(Policy::custom(|tentativa| {
            if tentativa.previous().len() < 5 && endereco_permitido(tentativa.url()) {
                tentativa.follow()
            } else {
                tentativa.stop()
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;
    let mut resposta = cliente
        .get(url)
        .header("Accept-Language", lingua)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resposta.status().is_success() {
        return Err(format!("O site respondeu {}.", resposta.status()));
    }
    let mut corpo = Vec::new();
    while let Some(bloco) = resposta.chunk().await.map_err(|e| e.to_string())? {
        corpo.extend_from_slice(&bloco);
        if corpo.len() > MAX_BYTES {
            return Err("A página é demasiado grande.".into());
        }
    }
    Ok(String::from_utf8_lossy(&corpo).into_owned())
}

#[cfg(test)]
mod testes {
    use super::*;

    // usa a internet: cargo test --lib paginas -- --ignored
    #[test]
    #[ignore]
    fn le_uma_pagina_real() {
        let html = tauri::async_runtime::block_on(ler_pagina_produto(
            "https://pt.primor.eu/pt_pt/rexona-desodorizante-roll-on-invisible-aqua-anti-perspirante-85438.html".into(),
        ))
        .unwrap();
        assert!(html.contains("application/ld+json"));
    }

    // usa a internet: cargo test --lib paginas -- --ignored
    #[test]
    #[ignore]
    fn le_cotacao_e_cambio_reais() {
        let html = tauri::async_runtime::block_on(ler_cotacao("AMZN:NASDAQ".into())).unwrap();
        assert!(html.contains("(AMZN)") && html.contains("N6SYTe"));
        let xml = tauri::async_runtime::block_on(ler_cambio()).unwrap();
        assert!(xml.contains("USD"));
    }

    // usa a internet: cargo test --lib paginas -- --ignored
    #[test]
    #[ignore]
    fn le_historico_real() {
        let html = tauri::async_runtime::block_on(ler_historico_acao("VWCE.DE".into())).unwrap();
        assert!(html.contains("Adjusted price"));
    }

    #[test]
    fn historico_recusa_simbolos_estranhos() {
        for mau in ["", "a/b", "AMZN/../x", "AMZN?x=1", "amzn", "ABCDEFGHIJKLMNOP"] {
            assert!(tauri::async_runtime::block_on(ler_historico_acao(mau.into())).is_err(), "{mau}");
        }
    }

    #[test]
    fn so_aceita_simbolos_simples() {
        for bom in ["AMZN:NASDAQ", "VWCE:AMS", "BRK.B:NYSE"] {
            assert!(simbolo_valido(bom), "{bom}");
        }
        for mau in ["AMZN", "amzn:NASDAQ", ":NYSE", "A:", "A/../b:NYSE", "A:NYSE?x=1", "A B:NYSE", "A:NY:SE"] {
            assert!(!simbolo_valido(mau), "{mau}");
        }
    }

    #[test]
    fn so_aceita_paginas_publicas_em_https() {
        let aceita = |s: &str| endereco_permitido(&Url::parse(s).unwrap());
        assert!(aceita("https://www.continente.pt/produto/arroz-1.html"));
        assert!(aceita("https://pt.primor.eu/pt_pt/rexona.html"));
        for mau in [
            "http://www.continente.pt/a",
            "https://localhost/a",
            "https://127.0.0.1/a",
            "https://192.168.1.1/a",
            "https://[::1]/a",
            "https://servidor/a",
            "https://nas.local/a",
            "https://site.pt:8443/a",
            "https://www.amazon.es/dp/X",
            "file:///c:/a",
        ] {
            assert!(!aceita(mau), "{mau}");
        }
    }
}
