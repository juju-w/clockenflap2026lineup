# 音乐节模板

这份模板复用当前鸡飞网站的阵容海报、艺人详情、时间表、地图和图片分享。它是无后端的静态页面，保留英文默认、中文切换、手机长按预览、本地收藏和小红书适配。

## 模块

| 模块配置 | 观众看到什么 | 需要的资料 |
|---|---|---|
| 阵容海报（基础） | 名字按主次字号排布，可按演出日高亮 | 艺人名单、分日；可指定每行排版 |
| `artistDetails` | 点击名字展开简介、照片、风格 | 中英文简介、可选照片 |
| `albums` | 推荐专辑封面，放大和复制作品名 | 专辑名、年份、可选封面 |
| `wishlist` | 想看按钮、个人名单、日期选择 | 使用同一份艺人 ID |
| `schedule` | 舞台表／时间线、撞场提醒 | 已公布的舞台和含时区的起止时间 |
| `map` | 官方地图、缩放、保存、图例 | 本地地图原图、尺寸和来源 |
| `share` | 单日／多日阵容与时间表图片；可附地图 | 复用当前选择 |
| `qr` | 分享图底部的扫码入口 | 已部署的 HTTPS 网站地址 |

没有发布的时间表不显示时间表入口；没有地图文件不显示地图入口。专辑为空的艺人仍可浏览简介。关闭想看会同时关闭个人分享。地图保存仍可单独使用。

## 新建音乐节

复制 `examples/weekender/`，在新文件夹中修改：

- `festival.json`：名称、年份、地点、时区、日期、主题、模块开关、网站地址。
- `artists.json`：艺人资料与专辑。
- `schedule.json`：官方舞台与场次。没有时间表时可以暂不提供此文件。
- `assets/`：你有权使用的艺人照片、专辑封面、官方地图。

```sh
python3 scripts/build.py web --festival examples/weekender
python3 scripts/build.py xhs --festival examples/weekender
```

示例产物是 `dist/field-notes-demo-web/` 和 `dist/field-notes-demo-xhs/`，并各有 ZIP。默认的 `python3 scripts/build.py web` 仍构建当前鸡飞站点。配置错误或缺少图片会中止构建。

示例的艺人、作品、场次均为虚构，页面和导出的分享图有明确演示标识。正式使用时替换资料，取消 `demo`，填写真实 `publicUrl` 再启用二维码。

## 配置示例

```json
{
  "schemaVersion": 1,
  "id": "my-festival-2027",
  "name": {"en": "My Festival", "zh": "我的音乐节"},
  "year": 2027,
  "publicUrl": "https://your-domain.example/festival/",
  "timezone": "Asia/Shanghai",
  "modules": {
    "artistDetails": true, "albums": true, "wishlist": true,
    "schedule": true, "map": false, "share": true, "qr": true
  }
}
```

这是字段节选，完整的可构建示例见 `examples/weekender/festival.json`。`days` 支持一天或多天，每天有稳定 `id`、真实 ISO 日期、短标签和颜色。不要把日期数字当作业务 ID；换日或跨年不需要改渲染器。

`poster.rows` 和 `poster.sizes` 可保留海报的咖位与排版，也可省略，让模板自动分行。`poster.headerArt`／`footerArt` 可换成本音乐节自己的装饰图，省略即可隐藏。`theme` 使用六位十六进制颜色。

## 艺人和时间表

沿用简单数据字段，参照示例的完整结构：

- 艺人 `id` 使用小写字母与数字，后续更新保持稳定。
- `name`、可选 `nameZh`；`intro` 中文和 `introEn` 英文；`genres`、`avatar`、`albums`。
- `officialDay` 对应配置里的日期 ID。尚未确定日期的艺人可以浏览资料，确定分日后再进入按日收藏与导出。
- 场次有独立 `id`、`artistId`、`artistIds`、`day`、`stageId`、`start`、`end`、`sourceId`。
- `start`／`end` 必须带真实日期和 UTC 偏移，例如 `2027-05-02T00:30:00+08:00`。
- 跨午夜演出仍归属于官方指定的音乐节日，结束时间写次日真实日期；模板会显示 `(+1)`。撞场按实际时间计算。
- 有合作演出时在 `artistIds` 列出所有参与艺人，用同一个场次 ID，避免重复选择。
- 只有真实官方信息可以标为 `status: "official"`。测试资料必须使用 `demo: true` 和 `status: "demo"`。

`published: false` 表示尚未公布时间表。`sources` 记录来源；有原表时使用 `id: "official-<dayId>"` 和本地 `local` 图片路径。`familyProgramme` 可提供独立家庭节目表图片，也可省略。

## 存储与分享

每个音乐节默认使用自己的 `id` 生成存储键，避免收藏串到其他音乐节。当前鸡飞配置显式保留 `cf2026-*` 旧键，原来的想看不会丢。

构建时根据 `publicUrl` 自动生成本地二维码 SVG，动态选择进入时间表还是阵容页。换网站域名后重新构建即可，不需要另找二维码服务。二维码使用 Q 纠错、四模块留白和整数像素缩放。不要把访问者身份或个人选择塞进默认入口 URL。

网页版和小红书版共用组件与数据。网页复制、下载和外链归 `platform-web.js`；小红书原生保存归 `platform-xhs.js`。离线版仍检查 200 文件和 10 MiB 上限；构建通过不等于已通过小红书真机审核。

## 组件边界

- `festival-config.js`：当前鸡飞配置；新活动可以使用独立 JSON 预设。
- `festival.js`：品牌、日期、主题、模块开关、独立存储键。
- `app.js`：海报、预览、艺人详情、个人名单。
- `schedule.js`：时间表、单场选择、时间冲突、时间表导出。
- `map.js`：地图与图例。
- `share-image.js`：共用图片页脚与二维码。
- `scripts/festival_config.py`：构建前的数据和来源校验。
- `scripts/make-qr.js`：离线二维码生成，使用随源码附带的 MIT 实现。

## 可复用源码包

运行 `python3 scripts/package_template.py` 可得到 `dist/festival-template.zip`。包含通用代码、双日演示资料、构建工具和文档；不包含鸡飞艺人照片、唱片封面及官方地图。
