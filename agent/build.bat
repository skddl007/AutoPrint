@echo off
REM Run on Windows. Before this:
REM  1. Set DEFAULT_SERVER in config.py to your https:// domain
REM  2. Put the 64-bit portable SumatraPDF.exe in agent\vendor\  (sumatrapdfreader.org)
if not exist vendor\SumatraPDF.exe (echo Missing vendor\SumatraPDF.exe & exit /b 1)
python -m venv .venv || exit /b 1
call .venv\Scripts\activate
pip install -r requirements.txt pyinstaller || exit /b 1
pyinstaller --noconfirm --clean --windowed --name QRPrintAgent --add-data "vendor;vendor" --hidden-import keyring.backends.Windows main.py || exit /b 1
echo.
echo Built dist\QRPrintAgent\QRPrintAgent.exe
echo Now open installer.iss in Inno Setup and click Compile to get PrintAgentSetup.exe
