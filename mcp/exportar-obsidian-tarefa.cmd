@echo off
rem Usado pela tarefa diaria do Windows: exporta sem janela nem pausa e guarda o resultado no log.
cd /d "%~dp0"
echo [%date% %time%] >> exportar-obsidian.log
node exportar-obsidian.mjs >> exportar-obsidian.log 2>&1
