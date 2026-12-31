# Agent Assets Forge

Windows PC 单机美术工作台。使用本机 Codex 处理参考图、提示词与候选作品。演示工程「云港信使」包含七类独立入口，使用同一份版本化工程数据。信使使用已确认的 Q 版整身稿与 Blender 三维素体。卫士保留为跨骨架测试样例。[Q 版造型研究](docs/SD-study.md)整理了用户给定的花瓣参考和 Cygames 制作访谈。

## 编辑信使的素体和动作

打开[跑步时间轴](http://127.0.0.1:3968/#run)。首次点「跑步示例」添加片段。在左栏将姿势拖到轨道，拖动菱形改时间，选中菱形可调整支撑脚。暂停后在三维素体上微调，再看右侧 Cocos 中的穿戴跟随。[跑步与补间说明](docs/Run.md) · [独立引擎预览](http://127.0.0.1:3968/game/?run=1&clean=1)

在 [姿势库](http://127.0.0.1:3968/#poses) 浏览 17 个日常、移动和战斗姿势。点击缩略图套用到当前帧，右侧可继续微调骨骼和穿戴，左下「保存当前姿势」会把修改收进「我的」。[使用说明](docs/Pose-library.md)。

打开 [立体素体](http://127.0.0.1:3968/#anatomy)，选择「比例」「骨骼」或「姿势」。单击膝盖后，拖动脚踝调整屈膝角度。并排视图即时显示 Creator 结果，也可以另开[联动窗口](http://127.0.0.1:3968/game/?live=1)。按画布顶部「叠图」即可调整透明度。按右侧「去配饰」或「完整着装」后，切换到 Cocos 预览。详见[源文件与验证说明](docs/Courier-body.md)。

## 打开

本机已构建时打开 [工作台](http://127.0.0.1:3968/)、[造型对照](http://127.0.0.1:3968/#study) 或 [Creator 的独立示例](http://127.0.0.1:3968/game/)。关闭服务后可在项目目录运行 npm start 打开桌面版。浏览器版使用 npm run dev，修改前端源码后先运行 npm run build。请只开一个编辑窗口，版本冲突时刷新后对照历史。

基础时间轴需要 Node 24 和 Git，独立预览需要 Creator 3.8.8。按需安装支持生图的 Codex CLI、Blender 和编译笔刷所需的 MSYS2 UCRT64 GCC。首次完整安装依次执行下列命令。

```powershell
npm ci
npm run setup
npm run check
npm run creator
npm start
```

安装脚本会按固定版本获取骨骼编辑器和笔刷依赖。只使用时间轴可跳过 npm run setup。只准备 Cocos 源资源时可运行 npm run creator:prepare，随后在编辑器打开 examples/cocos-3.8.8/assets/Gallery.scene。首次构建会从 assets 生成资源副本，无需本机旧存档。默认可执行文件为 E:/Blender/blender.exe、E:/CocosEditors/Creator/3.8.8/CocosCreator.exe 和 D:/MSYS2/bin/ucrt64/bin/gcc.exe。用 BLENDER、COCOS_CREATOR、FORGE_CC、FORGE_CODEX 覆盖。服务仅绑定 127.0.0.1，默认端口 3968，可通过 PORT 修改。

## 工作方式

- 在 Codex 中使用 $asset-forge。项目技能位于 .agents/skills。工作台会用 Codex app-server 启动一次性只读会话。生成时会把所选参考、底图、设定笔记和提示发给模型。无需本地训练。明确采用前，风格建议留在候选区。
- 角色设定先做完整三视图、道具与色板。智能模式可分析分工，专业模式可指定取样范围、排除项、优先级。新图先在工作台审阅。
- SD 战斗角色先做整身设计。对照身体、纯色剪影和小图，通过后再做分件。角色选项使用两种示例骨架，切件取样在 1254 × 1254 图集坐标中调整。图集仍需手工检查接缝。
- 战斗动作可调整转角、时间、速度和命中事件。卫士继承信使同名语义轨，手臂按长度差做角度补偿，目标专用关键帧优先。专业编辑器独立保存完整源稿，回写模板骨骼位置、旋转与旋转轨。新增骨架层级、约束及专业编辑器网格不会自动同步到运行时。
- 剧情立绘和主页动态共享两张表情稿。主页以切换表情、整体呼吸及倾摆为主，尚未实现分层面部变形。场景支持远近景与视差，Blender 可渲染可调节的邮筒前景，采用后会替换当前前景图。战斗特效使用武器轨迹、命中事件和粒子绘制。
- 工作台保留源图、笔触合成记录、保护区和版本副本。图层保护限制编辑源素材，动画仍可带动已锁定部件。共享底图和共用参数改动会同步使用方。修改设定稿不会自动重绘其他位图。当前工具库可生成已有参数的组合控件，经测试后登记，可停用。独立新算法仍需开发。
- 工程数据位于 .forge，包括 history.sqlite、media 和各次 Blender 源稿。备份前退出服务，保留整个目录及 assets。演示工程 examples/cocos-3.8.8/assets/resources 中同名资源由工作台维护，不要在该目录编辑唯一副本。
- 每次保存会刷新示例源资源。工作台内的 Cocos 预览通过同源消息实时读取新版本。单独打开 /game/ 使用上次 Creator 构建快照，按 1 到 4 切场景，A 切动作，R 换人，空格攻击。更新独立构建执行 npm run creator。
- 完整导出包含 Stage.ts、resources 和两套 DragonBones 文件，单项导出是对应的图片或数据子集。直接预览请使用包含已绑定 Gallery.scene 的示例工程。当前未验证 Windows 原生打包或移动端。

## 仓库与验证

源码、锁文件、技能、原画、动态补图、图集、可编辑分件、Blender 素体和示例场景随仓库分发。个人参考图、存档、缓存、测试及录屏留在本地。npm run check 运行类型检查和生产构建。运行 npm run creator 后可在 PC 的 Cocos 预览中检查接地、穿戴、握点和循环衔接。

专业组件来源见 [Skeletal Animation Editor](https://github.com/skeletal-animation/editor)、[libmypaint](https://github.com/mypaint/libmypaint)、[Blender](https://www.blender.org/)。第三方代码和二进制在 .cache 中按需安装，重新分发时请检查各自许可和声明。
