' Usado pela tarefa do Windows: corre a exportacao do Obsidian sem abrir janela.
Set sh = CreateObject("WScript.Shell")
pasta = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "cmd.exe /c """ & pasta & "\exportar-obsidian-tarefa.cmd""", 0, True
