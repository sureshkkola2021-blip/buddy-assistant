@echo off
title Buddy - AI Study & English Tutor
cd /d "%~dp0"
echo Starting Buddy full-stack server on http://localhost:8000 ...
start "" http://localhost:8000
"backend\.venv\Scripts\python.exe" -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
pause
