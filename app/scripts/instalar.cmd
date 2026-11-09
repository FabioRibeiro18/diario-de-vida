@echo off
rem Instala a versao acabada de gerar. Lancar com explorer.exe (fora do contentor do Claude).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
