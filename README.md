我想做一个无限画布，用来生成语音


无限画布上可以创建文字对象和上传音频对象,
文字对象分为: 
    speech(默认) 右键可以选择音色,然后生成语音
    音效的描述(雷声) 右键可以生成音效
    音色的描述(一个沉稳的中年男性) 右键可以生成音色
    音乐描述 右键可以生成音乐/纯音乐
    音乐歌词 右键可以生成音乐(不需要纯音乐)
可以通过下拉框修改文字的类型

音频对象分为:
    音色(默认) 右键可以生成语音/音乐
    音乐 一般是生成结果
    音效 一般是生成结果


右键空白就可以生成


下方有一个控制栏, 手指代表拖动鼠标代表框选


```
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Play, Square, Hand, MousePointer2, Sparkles, 
  UploadCloud, CheckCircle2, Loader2, Inbox, X, ListTodo
} from 'lucide-react';

export default function App() {
  // --- 画布与节点状态 ---
  const [nodes, setNodes] = useState([]);
  const [playingId, setPlayingId] = useState(null);

  // --- 交互与视图引擎状态 ---
  const [interactionMode, setInteractionMode] = useState('pan'); 
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const bgRef = useRef(null);
  const transform = useRef({ x: 0, y: 0, scale: 1 });
  const isDraggingCanvas = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });

  // --- 挂机任务系统状态 ---
  const [isTaskPanelOpen, setIsTaskPanelOpen] = useState(false);
  // 默认给一个测试剧本，模拟用户下班前粘贴的内容
  const [scriptInput, setScriptInput] = useState(
    "[萝莉音]: 哇，这也太酷了吧！\n[萝莉音]: 我们接下来去哪里玩？\n[萝莉音]: 肚子好饿，想吃草莓蛋糕。\n[御姐音]: 呵呵，不过是些小把戏罢了。\n[御姐音]: 计划已经开始，随时待命。\n[大叔音]: 现在的年轻人啊，真有活力。\n[大叔音]: 喝杯茶休息一下吧。"
  );
  
  const [tasks, setTasks] = useState([]);
  const [inboxCount, setInboxCount] = useState(0);

  // --- 画布基础逻辑 ---
  const updateTransform = useCallback(() => {
    if (contentRef.current) {
      contentRef.current.style.transform = `translate(${transform.current.x}px, ${transform.current.y}px) scale(${transform.current.scale})`;
    }
    if (bgRef.current) {
      bgRef.current.style.backgroundSize = `${32 * transform.current.scale}px ${32 * transform.current.scale}px`;
      bgRef.current.style.backgroundPosition = `${transform.current.x}px ${transform.current.y}px`;
    }
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      e.preventDefault();
      const scaleAdjust = e.deltaY * -0.002;
      const newScale = Math.min(Math.max(0.2, transform.current.scale * Math.exp(scaleAdjust)), 3);
      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const ratio = 1 - newScale / transform.current.scale;
      transform.current.x += (mouseX - transform.current.x) * ratio;
      transform.current.y += (mouseY - transform.current.y) * ratio;
      transform.current.scale = newScale;
      updateTransform();
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    updateTransform();
    return () => container.removeEventListener('wheel', handleWheel);
  }, [updateTransform]);

  const handleMouseDown = (e) => {
    if (e.target.closest('.no-drag')) return; 
    if (interactionMode === 'pan') {
      isDraggingCanvas.current = true;
      lastMousePos.current = { x: e.clientX, y: e.clientY };
    }
  };

  const handleMouseMove = (e) => {
    if (isDraggingCanvas.current) {
      transform.current.x += e.clientX - lastMousePos.current.x;
      transform.current.y += e.clientY - lastMousePos.current.y;
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      updateTransform();
    }
  };

  const handleMouseUp = () => {
    isDraggingCanvas.current = false;
  };

  // --- 挂机任务业务逻辑 ---

  // 1. 解析剧本
  const parseScript = (text) => {
    const lines = text.split('\n');
    const parsedLines = [];
    const regex = /\[(.*?)\]:\s*(.*)/;

    lines.forEach(line => {
      const match = line.match(regex);
      if (match && match[2].trim()) {
        parsedLines.push({
          voice: match[1].trim(),
          text: match[2].trim()
        });
      }
    });
    return parsedLines;
  };

  // 2. 提交批处理任务
  const handleSubmitBatchTask = () => {
    const parsedData = parseScript(scriptInput);
    if (parsedData.length === 0) {
      alert("未解析到有效台词，请按照 [音色名]: 台词 格式输入");
      return;
    }

    const taskId = `task-${Date.now()}`;
    const newTask = {
      id: taskId,
      name: `批量剧本生成 (${parsedData.length}条)`,
      status: 'processing', 
      progress: 0,
      total: parsedData.length,
      data: parsedData,
      harvested: false,
      createdAt: new Date().toLocaleTimeString()
    };

    setTasks(prev => [newTask, ...prev]);
    simulateBackendProcessing(taskId, parsedData);
  };

  // 3. 模拟后端异步处理 (假设下班后电脑慢慢跑)
  const simulateBackendProcessing = (taskId, data) => {
    let current = 0;
    // 加快一点模拟速度，实际可能每个音频要几秒
    const interval = setInterval(() => {
      current += 1;
      
      setTasks(prevTasks => prevTasks.map(t => {
        if (t.id === taskId) {
          const progress = Math.floor((current / data.length) * 100);
          return { ...t, progress, status: current >= data.length ? 'completed' : 'processing' };
        }
        return t;
      }));

      if (current >= data.length) {
        clearInterval(interval);
        // 生成完成不直接上屏，放入收件箱
        setInboxCount(prev => prev + data.length);
      }
    }, 400); 
  };

  // 4. 收割结果 (智能网格排版核心逻辑)
  const harvestInbox = () => {
    if (inboxCount === 0) return;
    
    setTasks(prevTasks => {
      const updatedTasks = [...prevTasks];
      const completedUnharvested = updatedTasks.filter(t => t.status === 'completed' && !t.harvested);
      
      if (completedUnharvested.length === 0) return updatedTasks;

      let newNodes = [];
      const groupedByVoice = {};

      // 按音色对所有新任务的数据进行分组归类
      completedUnharvested.forEach(task => {
        task.data.forEach(item => {
          if (!groupedByVoice[item.voice]) groupedByVoice[item.voice] = [];
          groupedByVoice[item.voice].push(item);
        });
        task.harvested = true; // 标记为已提取
      });

      // 计算起始位置（在当前屏幕中心稍微偏移的地方展开）
      const startX = (window.innerWidth / 2 - transform.current.x) / transform.current.scale;
      const startY = (window.innerHeight / 2 - transform.current.y) / transform.current.scale;

      const COL_WIDTH = 280; // 每列（每个音色）的间距
      const ROW_HEIGHT = 80; // 每行（每句台词）的间距

      let colIndex = 0;
      Object.keys(groupedByVoice).forEach(voiceName => {
        const lines = groupedByVoice[voiceName];
        
        // 为该音色生成一个列头节点 (可选的视觉优化)
        newNodes.push({
          id: `header-${Date.now()}-${colIndex}`,
          type: 'header',
          text: `🎙️ ${voiceName} (${lines.length}条)`,
          x: startX + colIndex * COL_WIDTH,
          y: startY - 60,
        });

        // 垂直排列该音色的所有节点
        lines.forEach((item, rowIndex) => {
          newNodes.push({
            id: `node-${Date.now()}-${Math.random()}`,
            type: 'tts',
            voice: item.voice,
            text: item.text,
            x: startX + colIndex * COL_WIDTH,
            y: startY + rowIndex * ROW_HEIGHT,
          });
        });
        colIndex++;
      });

      setNodes(prev => [...prev, ...newNodes]);
      setInboxCount(0); // 清空收件箱角标
      return updatedTasks;
    });
  };

  return (
    <div
      ref={containerRef}
      className="relative w-screen h-screen overflow-hidden bg-gray-50 font-sans select-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{ cursor: interactionMode === 'pan' ? (isDraggingCanvas.current ? 'grabbing' : 'grab') : 'default' }}
    >
      {/* 动态网格背景层 */}
      <div
        ref={bgRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle, #cbd5e1 1.5px, transparent 1.5px)`,
          backgroundSize: '32px 32px',
          backgroundPosition: '0px 0px'
        }}
      />

      {/* 无限画布内容层 */}
      <div ref={contentRef} className="absolute top-0 left-0 w-full h-full pointer-events-none" style={{ transformOrigin: '0 0' }}>
        {nodes.map((node) => (
          <div
            key={node.id}
            className={`absolute pointer-events-auto flex items-center rounded-xl shadow-md border px-3 py-2 transition-all 
              ${node.type === 'header' 
                ? 'bg-blue-600 text-white border-blue-700 font-bold shadow-blue-200/50 scale-105' 
                : 'bg-white border-gray-200 hover:border-blue-300 hover:shadow-lg'}`}
            style={{ left: node.x, top: node.y, transform: 'translate(-50%, -50%)', minWidth: node.type === 'header' ? '200px' : '220px' }}
          >
            {node.type !== 'header' && (
              <div 
                className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mr-3 cursor-pointer hover:bg-blue-200 transition-colors shrink-0"
                onClick={() => setPlayingId(node.id)}
              >
                {playingId === node.id ? <Square size={14} className="fill-current" /> : <Play size={14} className="ml-1 fill-current" />}
              </div>
            )}
            <div className="flex flex-col flex-1 min-w-0">
              {node.type !== 'header' && (
                <span className="text-[10px] text-gray-400 font-medium mb-0.5 uppercase">{node.voice}</span>
              )}
              <div className={`text-sm truncate w-full ${node.type === 'header' ? 'text-center' : 'text-gray-700'}`}>
                {node.text}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 顶部中央：主工具栏 */}
      <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-md p-1.5 rounded-2xl shadow-lg border border-gray-200 flex space-x-1 z-40 no-drag">
        <button
          onClick={() => setInteractionMode('pan')}
          className={`p-2.5 rounded-xl flex items-center transition-colors ${interactionMode === 'pan' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50'}`}
        >
          <Hand size={20} />
        </button>
        <div className="w-px h-6 bg-gray-200 self-center mx-2" />
        <button
          onClick={() => setIsTaskPanelOpen(true)}
          className="px-4 py-2.5 rounded-xl flex items-center text-sm font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
        >
          <ListTodo size={18} className="mr-2" />
          后台挂机任务
        </button>
      </div>

      {/* 顶部偏右：收件箱 (仅在有内容时显眼) */}
      <div className="absolute top-6 right-8 z-40 no-drag">
        <button
          onClick={harvestInbox}
          disabled={inboxCount === 0}
          className={`group flex items-center px-5 py-3 rounded-2xl shadow-lg border transition-all duration-300
            ${inboxCount > 0 
              ? 'bg-green-500 border-green-600 text-white hover:bg-green-600 hover:shadow-green-500/30 hover:scale-105' 
              : 'bg-white border-gray-200 text-gray-400 opacity-80'}`}
        >
          <Inbox size={20} className={inboxCount > 0 ? 'animate-bounce' : ''} />
          <span className="ml-2 font-medium">
            提取音频 ({inboxCount})
          </span>
          {inboxCount > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full border-2 border-white shadow-sm">
              New
            </span>
          )}
        </button>
      </div>

      {/* 下班挂机剧本中心 Modal */}
      {isTaskPanelOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 no-drag">
          <div className="bg-white rounded-3xl shadow-2xl w-[800px] h-[600px] flex overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-200">
            
            {/* 左侧：剧本输入区 */}
            <div className="flex-1 flex flex-col p-6 bg-gray-50 border-r border-gray-200">
              <h2 className="text-lg font-bold text-gray-800 flex items-center mb-4">
                <UploadCloud size={20} className="mr-2 text-blue-500" />
                剧本导入 (支持多音色)
              </h2>
              <p className="text-xs text-gray-500 mb-3">格式要求：[音色名称]: 台词。下班前贴入，点击生成即可走人。</p>
              <textarea
                className="flex-1 w-full bg-white border border-gray-300 rounded-xl p-4 text-sm resize-none focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-mono leading-relaxed"
                value={scriptInput}
                onChange={(e) => setScriptInput(e.target.value)}
                placeholder="[萝莉音]: 哇！&#10;[大叔音]: 哈哈。"
              />
              <button
                onClick={handleSubmitBatchTask}
                className="mt-4 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium shadow-md transition-all flex items-center justify-center active:scale-95"
              >
                <Sparkles size={18} className="mr-2" />
                提交批量生成任务
              </button>
            </div>

            {/* 右侧：任务队列区 */}
            <div className="w-[320px] flex flex-col bg-white">
              <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-white sticky top-0">
                <h3 className="font-bold text-gray-700">任务队列</h3>
                <button onClick={() => setIsTaskPanelOpen(false)} className="p-1 hover:bg-gray-100 rounded-full text-gray-500">
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
                {tasks.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-gray-400 space-y-2">
                    <Inbox size={32} className="opacity-50" />
                    <span className="text-sm">暂无任务</span>
                  </div>
                ) : (
                  tasks.map(task => (
                    <div key={task.id} className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm">
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-sm font-medium text-gray-700 truncate max-w-[180px]">{task.name}</span>
                        <span className="text-xs text-gray-400">{task.createdAt}</span>
                      </div>
                      
                      {task.status === 'processing' ? (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs text-gray-500">
                            <span className="flex items-center"><Loader2 size={12} className="mr-1 animate-spin text-blue-500"/> 生成中...</span>
                            <span>{task.progress}%</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-blue-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${task.progress}%` }} />
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-center text-xs">
                          <span className="flex items-center text-green-600 font-medium">
                            <CheckCircle2 size={14} className="mr-1"/> 生成完成
                          </span>
                          <span className={task.harvested ? 'text-gray-400' : 'text-orange-500 font-medium'}>
                            {task.harvested ? '已提取' : '等待提取中'}
                          </span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            
          </div>
        </div>
      )}
    </div>
  );
}
```
