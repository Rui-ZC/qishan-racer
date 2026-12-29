# 参与贡献

## 本地开发

```bash
npm install
npm run dev
```

Windows 用户也可以运行根目录的 `start.bat`。

## 提交前检查

```bash
npm run build
node tools/verify_driving.mjs
```

涉及场景数据时，请说明数据来源、投影方式和授权信息。新增模型、贴图或音频必须在 `docs/ASSET_AUDIT.md` 或对应的 `CREDITS.txt` 中记录许可。

## Pull Request

- 说明修改范围和实际验证步骤。
- UI 文案保持中文项目语境。
- 不提交 `node_modules`、`.tmp`、密钥和本地运行日志。
