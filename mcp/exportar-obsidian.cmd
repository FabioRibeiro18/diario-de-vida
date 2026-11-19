@echo off
rem Exporta temas, notas e registos do Diario de Vida para o cofre do Obsidian.
cd /d "%~dp0"
node exportar-obsidian.mjs %*
pause
