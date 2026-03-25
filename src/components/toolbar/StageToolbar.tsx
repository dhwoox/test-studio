import { useState, useEffect } from 'react';
import { api } from '../../api';
import SettingsModal from '../modals/SettingsModal';
import { GitBranch, Settings, Moon, Sun, Terminal as TerminalIcon, FileText, ChevronDown } from 'lucide-react';
import { useStudioStore } from '../../store';

import './StageToolbar.css';

export default function StageToolbar() {
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [markdownMenuOpen, setMarkdownMenuOpen] = useState(false);
    const [terminalMenuOpen, setTerminalMenuOpen] = useState(false);

    const theme = useStudioStore(s => s.theme);
    const toggleTheme = useStudioStore(s => s.toggleTheme);
    const workingDir = useStudioStore(s => s.workingDir);
    const isTerminalOpen = useStudioStore(s => s.isTerminalOpen);
    const setTerminalOpen = useStudioStore(s => s.setTerminalOpen);
    const isTrackingOpen = useStudioStore(s => s.isTrackingOpen);
    const setTrackingOpen = useStudioStore(s => s.setTrackingOpen);
    const createMarkdownEditor = useStudioStore(s => s.createMarkdownEditor);
    const addCanvasTerminal = useStudioStore(s => s.addCanvasTerminal);
    const sessions = useStudioStore(s => s.sessions);
    const actSessions = useStudioStore(s => s.actSessions);
    const [gitBranch, setGitBranch] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        api.vcs.get()
            .then((data) => {
                if (!cancelled) setGitBranch(data?.branch || null);
            })
            .catch(() => {
                if (!cancelled) setGitBranch(null);
            });
        return () => {
            cancelled = true;
        };
    }, [workingDir]);

    const totalRunCount = sessions.length + actSessions.length;

    return (
        <>
            <div className="figma-toolbar">
                <span className="figma-toolbar__item figma-toolbar__item--metric" title="Saved performer and act runs">
                    <FileText size={12} className="icon-muted" />
                    <span>{totalRunCount} saved runs</span>
                </span>

                {gitBranch ? (
                    <span className="figma-toolbar__item" title={`Branch: ${gitBranch}`}>
                        <GitBranch size={12} className="icon-muted" />
                        <span>{gitBranch}</span>
                    </span>
                ) : null}

                <div className="figma-divider-v" />

                <div className="figma-toolbar__dropdown">
                    <button className="icon-btn" onClick={() => setTerminalMenuOpen(o => !o)} title="Diagnostics panels">
                        <TerminalIcon size={12} className={isTerminalOpen ? 'icon-active' : ''} />
                        <ChevronDown size={10} />
                    </button>
                    {terminalMenuOpen ? (
                        <div className="figma-toolbar__menu">
                            <button
                                className="figma-toolbar__menu-item"
                                onClick={() => {
                                    setTerminalOpen(!isTerminalOpen);
                                    setTerminalMenuOpen(false);
                                }}
                            >
                                {isTerminalOpen ? 'Hide' : 'Show'} pinned diagnostics
                            </button>
                            <button
                                className="figma-toolbar__menu-item"
                                onClick={() => {
                                    addCanvasTerminal();
                                    setTerminalMenuOpen(false);
                                }}
                            >
                                Add terminal probe to canvas
                            </button>
                        </div>
                    ) : null}
                </div>

                <button
                    className={`figma-toolbar__chip-toggle ${isTrackingOpen ? 'figma-toolbar__chip-toggle--active' : ''}`}
                    onClick={() => setTrackingOpen(!isTrackingOpen)}
                    title="Toggle change tracking"
                >
                    변경 추적
                </button>

                <div className="figma-toolbar__dropdown">
                    <button className="icon-btn" onClick={() => setMarkdownMenuOpen((open) => !open)} title="Scenario notes">
                        <FileText size={12} />
                        <ChevronDown size={10} />
                    </button>
                    {markdownMenuOpen ? (
                        <div className="figma-toolbar__menu">
                            <button
                                className="figma-toolbar__menu-item"
                                onClick={() => {
                                    createMarkdownEditor('tal');
                                    setMarkdownMenuOpen(false);
                                }}
                            >
                                New scenario brief
                            </button>
                            <button
                                className="figma-toolbar__menu-item"
                                onClick={() => {
                                    createMarkdownEditor('dance');
                                    setMarkdownMenuOpen(false);
                                }}
                            >
                                New investigation note
                            </button>
                        </div>
                    ) : null}
                </div>

                <button className="icon-btn" onClick={toggleTheme} title="Toggle theme">
                    {theme === 'dark' ? <Sun size={12} /> : <Moon size={12} />}
                </button>

                <button className="icon-btn" onClick={() => setSettingsOpen(true)} title="Settings">
                    <Settings size={12} />
                </button>
            </div>
            <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </>
    );
}
