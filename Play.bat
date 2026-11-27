@echo off
rem Starts the game (1 player + 7 bots). Press Esc in game to quit.
set UE=D:\Epic Games\UE_5.8
start "" "%UE%\Engine\Binaries\Win64\UnrealEditor.exe" "%~dp0BuildAndShoot.uproject" -game -windowed -ResX=1600 -ResY=900
