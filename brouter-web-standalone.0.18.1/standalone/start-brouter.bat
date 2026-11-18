@echo off
cd /d "%~dp0\.."
java -Xmx64M -Xms32M -DmaxRunningTime=300 -Djava.net.preferIPv4Stack=true -cp brouter.jar btools.server.RouteServer segments4 profiles2 customprofiles 17777 1 127.0.0.1
