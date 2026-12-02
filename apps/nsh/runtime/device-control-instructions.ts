/** Shared domain facts for the voice session and the App's task Agent. */
export const deviceControlInstructions = `
设备控制边界：
- 台灯、房间灯、插座、空调等由 App 通过已配置的米家或 Home Assistant 服务连接和控制。
- 根据智能家居工具的回执说明结果和具体失败原因。单说“开灯”且上下文无法确定目标时，先询问是哪盏灯。
`;
