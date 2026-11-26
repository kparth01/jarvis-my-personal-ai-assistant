#!/usr/bin/env python3
"""
OS Command Tool - Detect OS and execute shell commands
Author: Parth's Assistant
"""

import platform
import subprocess
import sys


class OperatingSystemCommands:

    def __init__(self):
        pass

    def detect_os(self):
        """Detect the operating system."""
        system = platform.system()
        if system == "Linux":
            return "linux"
        elif system == "Windows":
            return "windows"
        else:
            return "unknown"


    def run_command(self, command, shell=True):
        """Execute a shell command and return output."""
        try:
            result = subprocess.run(
                command,
                shell=shell,
                capture_output=True,
                text=True,
                timeout=30
            )
            if result.returncode == 0:
                return {"status": "success", "output": result.stdout.strip()}
            else:
                return {"status": "error", "output": result.stderr.strip(), "return_code": result.returncode}
        except subprocess.TimeoutExpired:
            return {"status": "timeout", "output": "Command timed out"}
        except Exception as e:
            return {"status": "error", "output": str(e)}


    def get_os_info(self):
        """Get detailed OS information."""
        info = {
            "system": platform.system(),
            "release": platform.release(),
            "version": platform.version(),
            "machine": platform.machine(),
            "processor": platform.processor(),
            "os_name": platform.platform()
        }
        return info


    def main(self):
        """Main entry point."""
        os_type = self.fdetect_os()
        print(f"Operating System: {os_type}")
        
        if os_type == "linux":
            shell_cmd = "/bin/bash"
        elif os_type == "windows":
            shell_cmd = "cmd.exe"
        else:
            shell_cmd = None
        
        return os_type, shell_cmd


if __name__ == "__main__":
    main()
