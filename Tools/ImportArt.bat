@echo off
rem Imports the candy map props (Tools/Art/FBX) and creates M_Candy. Run after Setup.bat.
setlocal
set UE=D:\Epic Games\UE_5.8
set PROJ=%~dp0..\BuildAndShoot.uproject
"%UE%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%PROJ%" -run=pythonscript -script="%~dp0import_candy.py" -unattended -nosplash -nop4 -NullRHI
echo Done.
