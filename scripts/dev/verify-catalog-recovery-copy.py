#!/usr/bin/env python3
"""Verify a separately stored wrapping-key recovery copy without displaying it."""
import getpass
import os
import pathlib
import re
import subprocess
import sys
import warnings

def main():
    if sys.platform != 'darwin' or os.getuid() == 0 or not sys.stdin.isatty():
        raise RuntimeError('Local interactive macOS operator required')
    if input('Confirm the copy was retrieved from a separate protected recovery store (RECOVERED_COPY): ') != 'RECOVERED_COPY':
        raise RuntimeError('No recovery check authorized')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        candidate = getpass.getpass('Recovered wrapping key (64 lowercase hexadecimal characters): ')
    if not re.fullmatch(r'[0-9a-f]{64}', candidate):
        raise RuntimeError('Invalid recovery-copy format')
    cwd = pathlib.Path(__file__).resolve().parents[2] / 'mysql/runtime'
    env = {'HOME':str(pathlib.Path.home()),'PATH':os.environ.get('PATH','/usr/bin:/bin:/usr/sbin:/sbin'),
           'VK_RECOVERY_COPY_CONFIRM':'INDEPENDENTLY_STORED_COPY'}
    try:
        result = subprocess.run(['node','provider-private-catalog-cli.mjs','verify-recovery-copy'],
                                cwd=cwd,env=env,input=(candidate+'\n').encode('ascii'),
                                timeout=30,check=False)
        return result.returncode
    finally:
        candidate = None

if __name__ == '__main__':
    try:
        sys.exit(main())
    except (RuntimeError,OSError,subprocess.SubprocessError,getpass.GetPassWarning):
        print('Recovery-copy check failed. No key changed or restored.',file=sys.stderr)
        sys.exit(1)
