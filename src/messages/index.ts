// 语言包入口：每个命名空间一个文件，新增命名空间时在这里登记
import en_common from "./en/common.json";
import en_labels from "./en/labels.json";
import en_shell from "./en/shell.json";
import en_demo from "./en/demo.json";
import en_home from "./en/home.json";
import en_lists from "./en/lists.json";
import en_create from "./en/create.json";
import en_builder from "./en/builder.json";
import en_studio from "./en/studio.json";
import en_scripts from "./en/scripts.json";
import en_launch from "./en/launch.json";
import en_control from "./en/control.json";
import en_result from "./en/result.json";
import en_library from "./en/library.json";
import en_onboard from "./en/onboard.json";
import en_overlays from "./en/overlays.json";
import en_tours from "./en/tours.json";
import en_kb from "./en/kb.json";
import en_shots from "./en/shots.json";
import en_fk from "./en/fk.json";
import zh_common from "./zh/common.json";
import zh_labels from "./zh/labels.json";
import zh_shell from "./zh/shell.json";
import zh_demo from "./zh/demo.json";
import zh_home from "./zh/home.json";
import zh_lists from "./zh/lists.json";
import zh_create from "./zh/create.json";
import zh_builder from "./zh/builder.json";
import zh_studio from "./zh/studio.json";
import zh_scripts from "./zh/scripts.json";
import zh_launch from "./zh/launch.json";
import zh_control from "./zh/control.json";
import zh_result from "./zh/result.json";
import zh_library from "./zh/library.json";
import zh_onboard from "./zh/onboard.json";
import zh_overlays from "./zh/overlays.json";
import zh_tours from "./zh/tours.json";
import zh_kb from "./zh/kb.json";
import zh_shots from "./zh/shots.json";
import zh_fk from "./zh/fk.json";

export const NAMESPACES = ["common","labels","shell","demo","home","lists","create","builder","studio","scripts","launch","control","result","library","onboard","overlays","tours","kb","shots","fk"] as const;

const en = { common: en_common, labels: en_labels, shell: en_shell, demo: en_demo, home: en_home, lists: en_lists, create: en_create, builder: en_builder, studio: en_studio, scripts: en_scripts, launch: en_launch, control: en_control, result: en_result, library: en_library, onboard: en_onboard, overlays: en_overlays, tours: en_tours, kb: en_kb, shots: en_shots, fk: en_fk };
const zh = { common: zh_common, labels: zh_labels, shell: zh_shell, demo: zh_demo, home: zh_home, lists: zh_lists, create: zh_create, builder: zh_builder, studio: zh_studio, scripts: zh_scripts, launch: zh_launch, control: zh_control, result: zh_result, library: zh_library, onboard: zh_onboard, overlays: zh_overlays, tours: zh_tours, kb: zh_kb, shots: zh_shots, fk: zh_fk };

export const MESSAGES = { en, zh } as const;
