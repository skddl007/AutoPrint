[Setup]
AppName=QR Print Agent
AppVersion=1.0.0
DefaultDirName={localappdata}\Programs\QRPrintAgent
PrivilegesRequired=lowest
OutputDir=dist
OutputBaseFilename=PrintAgentSetup
Compression=lzma2
SolidCompression=yes

[Files]
Source: "dist\QRPrintAgent\*"; DestDir: "{app}"; Flags: recursesubdirs

[Icons]
Name: "{userprograms}\QR Print Agent"; Filename: "{app}\QRPrintAgent.exe"
Name: "{userstartup}\QR Print Agent"; Filename: "{app}\QRPrintAgent.exe"

[Run]
Filename: "{app}\QRPrintAgent.exe"; Description: "Start QR Print Agent"; Flags: nowait postinstall skipifsilent
