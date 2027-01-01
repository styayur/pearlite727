# 独立复核方法

使用 [v0.18.0 正式标签](https://github.com/styayur/pearlite727/tree/v0.18.0)，源码提交 `df7358ae36dcae67dd27c303acb5c3de8b15088e`。`release-verification/return` 是实际回下载的四件附件。先在该目录执行 `sha256sum -c SHA256SUMS`。回到干净检出的正式提交，在下列命令的 DIRECTORY 位置传入包含四件附件的目录。线上复验只在生产仍运行该 SHA 时适用。

```sh
python scripts/verify_release.py DIRECTORY df7358ae36dcae67dd27c303acb5c3de8b15088e
python scripts/verify_release.py DIRECTORY df7358ae36dcae67dd27c303acb5c3de8b15088e --live
```

在另一空目录解开正式源码 ZIP 并进入目录。此轮采用 Node.js 24 与 Python 3.12。

```sh
npm test
python -I tests/stage_release.py
npm run build
mkdir -p local-audit
python scripts/validate_thermodynamics.py local-audit/thermodynamics.json
python scripts/validate_evidence.py local-audit/metrics.json
node scripts/knowledge_audit.mjs local-audit
node scripts/thalassa_audit.mjs local-audit
python -I scripts/thalassa_validate.py local-audit
```

用经回下载核验的 Web ZIP 在空目录解开，按 RUN.txt 启动 127.0.0.1 服务。下列浏览器试验使用 Python Playwright 和 Chrome。设置 CHROME_PATH 为本机实际可执行文件。制图、数值和 Jupyter 附加依赖按源码内 docs/REPRODUCIBILITY.md 和相应专题说明安装。浏览器测试输出使用空目录。

```sh
python tests/thalassa_browser.py http://127.0.0.1:8000 local-audit/tour chrome
python tests/t-draft_browser.py http://127.0.0.1:8000 local-audit/drawing --engine chrome
python tests/t-mech-browser.py http://127.0.0.1:8000 local-audit/mechanics chromium
python tests/t-marine-browser.py http://127.0.0.1:8000 local-audit/marine chrome
python tests/thalassa_soak.py http://127.0.0.1:8000 local-audit/soak.jsonl 720 5
```

复核原始完整证据包中已录制的线上与离线两份工程时，在本证据包解压后的顶层目录运行 `REV="$PWD/release-verification" python review/scripts/check-pairs.py`。它先独立核验各工程内的测量和装配引用，验证时间和标识格式，再对十份输出作按角色比较。单独核读和运行工程复算见 engineering-examples/README.md。保存的开发日志含当时的工作目录，只为溯源。重新执行以上工作不需要那些目录。

Cohesion 有独立的归档、正式源码和标签。重复其发行检验时使用 [v0.17.1](https://github.com/styayur/pearlite727/tree/v0.17.1) 的同名脚本及提交 `471616c3b9e4d80eed8f6dfc814d60e25763cd8f`。该历史版本的线上结果以当时的收据为准。
