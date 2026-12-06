# python3 tests/publish_local.py <证据目录>。测试钥与本机HTTP，绝不连接真实发布地址。
import functools,http.server,json,os,pathlib,shutil,subprocess,sys,tempfile,threading
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=pathlib.Path(sys.argv[1]).resolve();OUT.mkdir(parents=True,exist_ok=True)
TOOLS=pathlib.Path(os.environ["SUPERXD_TOOLS"]).resolve()
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path=="/v1/app/edu/catalog":self.path="/relay/catalog.json"
  elif self.path.startswith("/v1/app/edu/plugins/"):self.path="/relay/plugins/"+self.path.split("/")[-1]
  return super().do_GET()
with tempfile.TemporaryDirectory() as tmp:
 base=pathlib.Path(tmp);repo=base/"repo";shutil.copytree(ROOT,repo,ignore=shutil.ignore_patterns(".git",".tools","build","plugins"));(repo/"plugins").mkdir()
 subprocess.run(["git","init",str(repo)],check=True,capture_output=True)
 subprocess.run(["git","-C",str(repo),"add","."],check=True)
 subprocess.run(["git","-C",str(repo),"-c","user.name=Synthetic","-c","user.email=synthetic@example.org","commit","-m","synthetic"],check=True,capture_output=True)
 public=base/"public";relay=public/"relay";pages=public/"pages";relay.mkdir(parents=True);pages.mkdir()
 server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(public)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url="http://127.0.0.1:"+str(server.server_port)
 env={**os.environ,"SUPERXD_TOOLS":str(TOOLS),"LOCAL_RELAY":str(relay),"LOCAL_PAGES":str(pages),"RELAY_URL":url,"PAGES_BASE":url+"/pages"}
 log=open(OUT/"publish-local.log","w")
 def run(step,success=True):
  result=subprocess.run(["bash","scripts/publish.sh",step],cwd=repo,env=env,stdout=log,stderr=log)
  assert (result.returncode==0)==success,(step,result.returncode)
 def clear():shutil.rmtree(repo/"build",ignore_errors=True)
 def stage():return repo/"build/publish/site"
 try:
  run("prepare");assert (repo/"build/publish/skip").exists();clear()
  plugin=repo/"plugins/org.example.synthetic";shutil.copytree(repo/"template",plugin)
  # 两次构建相同输入，以相同提交时间签名。
  run("prepare");first=(stage()/"edu/catalog.json").read_bytes()
  clear();run("prepare");assert first==(stage()/"edu/catalog.json").read_bytes()
  run("relay")
  assert (relay/"plugins").is_dir() and (relay/"catalog.json").read_bytes()==first
  run("verify",False)
  assert not (repo/"build/publish/verified").exists()
  # 模拟Pages部署失败后同提交重跑，保持版本号且补齐镜像。
  clear();run("prepare");assert first==(stage()/"edu/catalog.json").read_bytes()
  shutil.copytree(stage(),pages,dirs_exist_ok=True);run("verify");run("prune")
  clear();run("prepare");assert (repo/"build/publish/skip").exists()
  for version in ["1.0.1","1.0.2"]:
   clear();file=plugin/"manifest.json";data=json.loads(file.read_text());data["version"]=version;file.write_text(json.dumps(data,ensure_ascii=False,indent=2))
   run("prepare");run("relay")
   shutil.rmtree(pages);shutil.copytree(stage(),pages)
   run("verify");run("prune")
  assert len(list((relay/"plugins").glob("*.sxdedu")))==2
  assert len(list((pages/"edu/plugins").glob("*.sxdedu")))==2
  # 下架已发版本且人工提前删掉下架包后，发布、核对与清理照常通过，不再保留下架包。
  clear();shutil.rmtree(plugin)
  for pkg in (relay/"plugins").glob("*.sxdedu"): pkg.unlink()
  (repo/"schools.json").write_text(json.dumps({"schools":[],"withdrawn":[{"id":"org.example.synthetic","version":"1.0.2"}]},ensure_ascii=False,indent=2))
  run("prepare");run("relay")
  shutil.rmtree(pages);shutil.copytree(stage(),pages)
  run("verify");run("prune")
  assert len(list((relay/"plugins").glob("*.sxdedu")))==0
  assert len(list((pages/"edu/plugins").glob("*.sxdedu")))==0
  # 网络核对篡改必须失败，不能获得清理资格。
  (pages/"edu/catalog.json").write_text("{}");run("verify",False)
  shutil.copytree(repo/"build/publish",OUT/"last-build",dirs_exist_ok=True)
  print("[PublishLocal] deterministic=true no_op=true retry=true version=4 retention=2 withdrawn_pruned=true mismatch_rejected=true")
 finally:log.close();server.shutdown();server.server_close()
