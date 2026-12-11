#ifndef Payload
  #error Payload must point to the publish directory
#endif
#ifndef Output
  #error Output must point to the artifact directory
#endif
[Setup]
AppId={{902D968E-AB46-4FCF-A7C6-9F4098D1BD0C}
AppName=NIX Amber
AppVersion=1.0.0
AppPublisher=Maicon — ELRAPOZITO
AppPublisherURL=https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop
DefaultDirName={localappdata}\Programs\NIX Code
DefaultGroupName=NIX Code
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
MinVersion=10.0.17763
OutputDir={#Output}
OutputBaseFilename=NIX-Code-1.0.0-Windows-x64-Setup
SetupIconFile=..\Desktop\Nix.ico
UninstallDisplayIcon={app}\NIX Code.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\NIX Code"; Filename: "{app}\NIX Code.exe"
Name: "{autodesktop}\NIX Code"; Filename: "{app}\NIX Code.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\NIX Code.exe"; Description: "{cm:LaunchProgram,NIX Code}"; Flags: nowait postinstall skipifsilent
