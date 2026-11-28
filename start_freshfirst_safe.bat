@echo off
title Fresh First Server

cd /d C:\FreshFirst_Teamwork\backend

set /p FRESHFIRST_SECRET_KEY=Enter your Fresh First secret key: 

if "%FRESHFIRST_SECRET_KEY%"=="" (
    echo Secret key is required.
    pause
    exit /b 1
)

call venv\Scripts\python.exe app.py
pause