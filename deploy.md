# 把这个站点放到公网上

整个 `painted-animation-site/` 文件夹就是成品站点：纯静态、相对路径、无后端、无构建步骤。
把它原样传上去即可，`index.html` 必须在**根目录**。

## 最快：Netlify Drop（约 1 分钟，不用命令行）

1. 打开 <https://app.netlify.com/drop>
2. 把 `painted-animation-site.zip`（或解压后的文件夹）拖进去
3. 拿到 `https://xxx.netlify.app` 的地址——这就是公开网址

不登录也能传，但匿名站点会在一小时后被回收；**先登录再拖**，站点就永久留在你的账号下，之后还能绑自定义域名。

## Cloudflare Pages（免费、国内访问一般较快）

1. <https://dash.cloudflare.com> → Workers & Pages → Create → Pages → *Upload assets*
2. 把文件夹拖进去，或上传 zip
3. 得到 `https://xxx.pages.dev`

## GitHub Pages（有 GitHub 账号就行）

```sh
cd painted-animation-site
git init && git add -A && git commit -m "painted animation site"
git branch -M main
git remote add origin https://github.com/<你的用户名>/painted-animation.git
git push -u origin main
```

仓库 → Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`。
一两分钟后得到 `https://<用户名>.github.io/painted-animation/`。
（项目页面在子路径下也能正常工作，站内全是相对路径。）

## 让 agent 直接发布

如果本机有 GitHub token（`repo` 权限）或 Netlify token，把 token 交给 agent 即可，用 API 建仓库 / 建站点并回传最终地址：

```sh
# GitHub
curl -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user/repos -d '{"name":"painted-animation","private":false}'
# 之后用 Contents API 逐个上传文件，再开 Pages

# Netlify
curl -H "Authorization: Bearer $NETLIFY_TOKEN" https://api.netlify.com/api/v1/sites -d '{"name":"painted-animation"}'
```

## 本机与局域网

```sh
node _tmp/serve-lan.mjs painted-animation-site 8088
```

- 本机：<http://127.0.0.1:8088/>
- 同一 WiFi 的手机：`http://<本机局域网 IP>:8088/`

## 上线前检查

- `media/demo.mp4` 12 MB，是整站最大的文件；想更快可以换成 720p 版本。
- 站点不含任何音乐版权素材；用户上传的歌只在浏览器内存里处理，不会上传。
- 浏览器直渲成片需要 Chrome / Edge 94+（WebCodecs），Safari 15+ 部分支持；不支持时页面会提示改走生成单。
