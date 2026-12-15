/* 模块顶层的监听、定时器、回调，都按名字登记，同一个名字只留最新的一份。
   开发时每改一次代码，模块会重新执行一遍，直接挂的话旧的那份还在，越积越多。
   两份「换页飞入」会互相拦下对方转发的换页事件，来回转个不停，主线程占满，页面就卡住了。
   线上每个模块只执行一次，行为不变。 */
type Host = Window & { __mounts?: Map<string, AbortController> };

/** 挂监听：addEventListener 时带上 { signal }，重新登记时旧的自动撤掉 */
export function mount(name: string, start: (signal: AbortSignal) => void) {
  if (typeof window === "undefined") return;
  const all = ((window as Host).__mounts ||= new Map());
  all.get(name)?.abort();
  const c = new AbortController();
  all.set(name, c);
  start(c.signal);
}

/** 一直跑的定时器 */
export function every(name: string, ms: number, fn: () => void) {
  mount(name, (signal) => {
    const t = setInterval(fn, ms);
    signal.addEventListener("abort", () => clearInterval(t));
  });
}

/** 一组回调：on 登记，run 依次执行 */
export function hooks<A extends unknown[] = []>() {
  const all = new Map<string, (...a: A) => void>();
  return { on: (name: string, fn: (...a: A) => void) => { all.set(name, fn); }, run: (...a: A) => all.forEach((f) => f(...a)) };
}
