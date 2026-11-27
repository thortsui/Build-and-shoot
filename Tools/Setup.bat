@echo off
rem Compiles the game and creates its materials/map. Run once, and again after code changes.
setlocal
set UE=D:\Epic Games\UE_5.8
set PROJ=%~dp0..\BuildAndShoot.uproject
echo [1/2] Compiling...
call "%UE%\Engine\Build\BatchFiles\Build.bat" BuildAndShootEditor Win64 Development -Project="%PROJ%" -WaitMutex -NoHotReload
if errorlevel 1 (echo Build failed. & pause & exit /b 1)
echo [2/2] Creating materials and map...
"%UE%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%PROJ%" -run=pythonscript -script="%~dp0setup_assets.py" -unattended -nosplash -nop4 -NullRHI
echo Done.
