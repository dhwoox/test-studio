import { useState, useCallback, useRef } from 'react';
import StageExplorer from './StageExplorer';
import './LeftSidebar.css';

export default function LeftSidebar() {
    const [sidebarWidth, setSidebarWidth] = useState(272);

    const useResize = (setter: (w: number) => void, min: number, max: number) => {
        const dragging = useRef(false);

        const onMouseDown = useCallback((e: React.MouseEvent) => {
            e.preventDefault();
            dragging.current = true;
            const startX = e.clientX;
            const startW = (() => {
                const el = (e.target as HTMLElement).parentElement;
                return el ? el.getBoundingClientRect().width : 240;
            })();

            const onMove = (ev: MouseEvent) => {
                if (!dragging.current) return;
                const delta = ev.clientX - startX;
                setter(Math.min(max, Math.max(min, startW + delta)));
            };
            const onUp = () => {
                dragging.current = false;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
        }, [setter, min, max]);

        return onMouseDown;
    };

    const onSidebarResize = useResize(setSidebarWidth, 220, 420);

    return (
        <div className="sidebar-container">
            <div className="figma-sidebar" style={{ width: sidebarWidth }}>
                <div className="sidebar-brief">
                    <span className="sidebar-brief__eyebrow">Suprema GSDK Console</span>
                    <strong className="sidebar-brief__title">test-studio</strong>
                    <p className="sidebar-brief__copy">
                        장치 연결, 이벤트 모니터링, 테스트 검증, OpenCode 분석 루프를 한 화면에 모읍니다.
                    </p>
                    <div className="sidebar-brief__chips" aria-hidden="true">
                        <span>장치 연결</span>
                        <span>이벤트</span>
                        <span>검증</span>
                        <span>OpenCode</span>
                    </div>
                </div>
                <div className="sidebar-main-top" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <StageExplorer />
                </div>
                <div className="sidebar-resize-handle" onMouseDown={onSidebarResize} />
            </div>
        </div>
    );
}
