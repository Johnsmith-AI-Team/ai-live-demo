import { getRequestConfig } from "next-intl/server";

// 界面语言在客户端切换（默认英文，?lang=zh 切中文），这里只给静态默认值
export default getRequestConfig(async () => ({ locale: "en-US", messages: {} }));
