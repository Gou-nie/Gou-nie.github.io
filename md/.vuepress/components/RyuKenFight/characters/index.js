/**
 * 角色注册表。
 *
 * 新增角色：在 characters/ 下建一个文件导出定义，然后在这里 import + 注册。
 * 每个角色对象支持以下字段（除 normals 外均可省略，省略即回落通用数据）：
 *
 *   normals  站立普攻帧表（必填，蹲/跳/必杀走通用 MOVES）
 *   moves    完整招式表，优先于 normals 与通用 MOVES；值设为 null 可屏蔽招式
 *   poses    角色专属姿势，按名字覆盖通用 POSES
 *
 * 招式可加 keyframes: [{ frame, pose, ease }] 做多段动作（只改表现，不改帧数据/判定），
 * 详见 render.js 的 keyframePose；首个完整示例见 characters/ryu.js 的 5LP / 5HP。
 *   lengths  骨骼长度，默认用通用 LENGTHS
 *   hurt     受击盒，默认用通用 HURT
 *   art      绘制特征（hair / headband 等），避免渲染层按角色 id 分支
 *   palette  配色
 *
 * 站立普攻帧数据说明（街霸6 官方帧表，60Hz）：
 *   血量按 1000 计，SF6 的伤害数值整体除以 10。
 *   硬直由命中帧差反推：
 *     hitstun   = active + recovery + 命中帧差
 *     blockstun = active + recovery + 防御帧差
 */

import { RYU } from "./ryu.js";
import { KEN } from "./ken.js";

export const FIGHTERS = {
  [RYU.id]: RYU,
  [KEN.id]: KEN,
};

/** 可选角色列表（按注册顺序），供选人界面使用。 */
export const FIGHTER_LIST = Object.values(FIGHTERS);
