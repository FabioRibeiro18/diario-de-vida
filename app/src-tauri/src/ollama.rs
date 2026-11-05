//! Ligação ao Ollama do próprio computador.
//!
//! O pedido sai daqui e não da janela porque o Ollama recusa a origem
//! `http://tauri.localhost`. O endereço é fixo: estes comandos só falam com o
//! Ollama local, nunca com outro servidor.

use std::time::Duration;

const BASE: &str = "http://127.0.0.1:11434";

fn cliente(segundos: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(segundos))
        .build()
        .map_err(|e| e.to_string())
}

async fn ler_resposta(resposta: reqwest::Response) -> Result<String, String> {
    let estado = resposta.status();
    let corpo = resposta.text().await.map_err(|e| e.to_string())?;
    if estado.is_success() {
        Ok(corpo)
    } else {
        Err(format!("Ollama respondeu {estado}: {corpo}"))
    }
}

#[tauri::command]
pub async fn ollama_modelos() -> Result<String, String> {
    let resposta = cliente(3)?
        .get(format!("{BASE}/api/tags"))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    ler_resposta(resposta).await
}

#[tauri::command]
pub async fn ollama_chat(corpo: String) -> Result<String, String> {
    let resposta = cliente(180)?
        .post(format!("{BASE}/api/chat"))
        .header("Content-Type", "application/json")
        .body(corpo)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    ler_resposta(resposta).await
}

#[cfg(test)]
mod testes {
    use super::*;

    // Precisa do Ollama a correr: cargo test -- --ignored
    #[test]
    #[ignore]
    fn fala_com_o_ollama_local() {
        let modelos = tauri::async_runtime::block_on(ollama_modelos()).expect("modelos");
        let valor: serde_json::Value = serde_json::from_str(&modelos).expect("json");
        let modelo = valor["models"][0]["name"].as_str().expect("um modelo");
        let corpo = serde_json::json!({
            "model": modelo,
            "stream": false,
            "messages": [{ "role": "user", "content": "Responde só: ok" }],
            "options": { "num_predict": 20 }
        });
        let resposta =
            tauri::async_runtime::block_on(ollama_chat(corpo.to_string())).expect("chat");
        let valor: serde_json::Value = serde_json::from_str(&resposta).expect("json");
        assert!(!valor["message"]["content"].as_str().expect("texto").is_empty());
    }
}
