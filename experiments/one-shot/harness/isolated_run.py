"""Run generated build/test with no access to host workspace or credentials.
Dependency installation is a distinct reviewed operation, scripts disabled.
For build/test, block networking via libseccomp in the child.
"""
import ctypes,errno,os,pathlib,shutil,subprocess,sys,tempfile
def main():
    root=pathlib.Path(sys.argv[1]).resolve()
    mode=sys.argv[2];args=sys.argv[3:]
    if mode not in ('install','offline'):raise ValueError('mode')
    if not root.is_dir():raise ValueError('candidate path')
    node=pathlib.Path(shutil.which('node')).resolve().parent.parent
    cmd=['bwrap','--unshare-user','--unshare-pid','--unshare-ipc','--unshare-uts',
         '--die-with-parent','--clearenv','--setenv','PATH','/node/bin:/usr/bin:/bin',
         '--setenv','HOME','/tmp','--setenv','npm_config_ignore_scripts','true',
         '--ro-bind','/usr','/usr','--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64',
         '--ro-bind',str(node),'/node','--proc','/proc','--dev','/dev','--tmpfs','/tmp',
         '--bind',str(root),'/candidate','--chdir','/candidate']
    with tempfile.TemporaryFile() as fd:
        if mode=='install':
            if args[:2] not in (['npm','install'],['npm','ci']) or '--ignore-scripts' not in args:raise ValueError('only scriptless npm install allowed')
            for p in ('/etc/resolv.conf','/etc/hosts','/etc/ssl/certs'):
                if os.path.exists(p):cmd+=['--ro-bind',p,p]
            # The host's documented network proxy configuration is inherited only if needed,
            # and is not part of the code/executable's source environment.
            for k in ('HTTPS_PROXY','HTTP_PROXY','NO_PROXY','https_proxy','http_proxy','no_proxy'):
                if os.environ.get(k):cmd+=['--setenv',k,os.environ[k]]
        else:
            lib=ctypes.CDLL('libseccomp.so.2')
            lib.seccomp_init.argtypes=[ctypes.c_uint32];lib.seccomp_init.restype=ctypes.c_void_p
            lib.seccomp_syscall_resolve_name.argtypes=[ctypes.c_char_p];lib.seccomp_syscall_resolve_name.restype=ctypes.c_int
            lib.seccomp_rule_add.argtypes=[ctypes.c_void_p,ctypes.c_uint32,ctypes.c_int,ctypes.c_uint]
            lib.seccomp_export_bpf.argtypes=[ctypes.c_void_p,ctypes.c_int]
            lib.seccomp_release.argtypes=[ctypes.c_void_p]
            ctx=lib.seccomp_init(0x7fff0000)
            for name in ['socket','socketpair','connect','bind','listen','accept','accept4','sendto','sendmsg','sendmmsg','recvfrom','recvmsg','recvmmsg']:
                nr=lib.seccomp_syscall_resolve_name(name.encode())
                if nr>=0 and lib.seccomp_rule_add(ctx,0x00050000|errno.EPERM,nr,0)!=0:raise RuntimeError('seccomp')
            if lib.seccomp_export_bpf(ctx,fd.fileno())!=0:raise RuntimeError('bpf')
            lib.seccomp_release(ctx);fd.seek(0);os.set_inheritable(fd.fileno(),True);cmd+=['--seccomp',str(fd.fileno())]
        result=subprocess.run(cmd+['--']+args,pass_fds=(fd.fileno(),),timeout=240)
        raise SystemExit(result.returncode)
if __name__=='__main__':main()
