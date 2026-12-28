# Direct3D-V3

- 来源：HF `wushuang98/Direct3D-V3`（Direct3D 作者本人 org（S2 官方仓删除后作者重开 v3，第七波 DROP 的复核回收），
  createdAt 2026-11-19，dl 6.9k / likes 256，image-to-3d）
- 入库日期：2026-12-28（omni 九榜扫描波）
- 尺寸口径：safetensors header 法实测 `shape_transformers_1024/model.safetensors` = 1.247B F32；
  512/1024/1536 三个分辨率导出为同骨干多导出，不累加（flux2-klein 单文件版先例）
- Comfy-Org/Direct3D-v3（dl 20.5 万）为转仓不收
- config：根 config.json 是 `{"model_index":…}` 占位 → config=null 虚线
