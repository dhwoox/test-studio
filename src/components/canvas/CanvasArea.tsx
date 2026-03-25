import { useCallback, useEffect, useState, useRef } from 'react';
import { ReactFlow, Background, useReactFlow, useNodesState } from '@xyflow/react';
import type { Node, NodeChange, ReactFlowInstance, Viewport } from '@xyflow/react';
import { useDroppable } from '@dnd-kit/core';
import { Hand, Maximize, Minimize, Maximize2, Minimize2 } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import { useStudioStore } from '../../store';
import AgentFrame from './AgentFrame';
import ActAreaFrame from './ActAreaFrame';
import MarkdownEditorFrame from './MarkdownEditorFrame';
import CanvasTerminalFrame from './CanvasTerminalFrame';
import CanvasTrackingFrame from './CanvasTrackingFrame';
import { hasModelConfig, resolvePerformerAgentId } from '../../lib/performers';
import { resolveActNodeLabel, resolveEffectiveActNodeSession } from '../../lib/acts';
import { computeActAutoLayout } from '../../lib/act-layout';
import { coerceStudioApiError } from '../../lib/api-errors';
import { showToast } from '../../lib/toast';
import { usePreventBrowserZoom } from '../../hooks/usePreventBrowserZoom';
import StageToolbar from '../toolbar/StageToolbar';
import CenterStatusIsland from './CenterStatusIsland';
import RunningTerminalSurface from './RunningTerminalSurface';
import TestCaseWorkbenchPanel from './TestCaseWorkbenchPanel';
import DeviceConnectionModule from './DeviceConnectionModule';
import ModuleInspectorPanel from './ModuleInspectorPanel';

function assetRefLabel(
    ref: { kind: 'registry'; urn: string } | { kind: 'draft'; draftId: string } | null | undefined,
    drafts: Record<string, { name?: string; slug?: string }>,
) {
    if (!ref) {
        return null;
    }
    if (ref.kind === 'draft') {
        const draft = drafts[ref.draftId];
        return draft?.name || draft?.slug || `Draft · ${ref.draftId.slice(0, 8)}`;
    }
    return ref.urn.split('/').pop() || ref.urn;
}

function danceSummaryLabel(
    refs: Array<{ kind: 'registry'; urn: string } | { kind: 'draft'; draftId: string }>,
    drafts: Record<string, { name?: string; slug?: string }>,
) {
    if (refs.length === 0) {
        return null;
    }

    const labels = refs
        .map((ref) => assetRefLabel(ref, drafts))
        .filter((label): label is string => !!label);

    if (labels.length === 0) {
        return `${refs.length} dance${refs.length === 1 ? '' : 's'}`;
    }

    return labels.length > 1 ? `${labels[0]} +${labels.length - 1}` : labels[0];
}

const nodeTypes = {
    performer: AgentFrame,
    actArea: ActAreaFrame,
    markdownEditor: MarkdownEditorFrame,
    canvasTerminal: CanvasTerminalFrame,
    stageTracking: CanvasTrackingFrame,
};

type CanvasNodeKind = 'performer' | 'actArea' | 'markdownEditor' | 'canvasTerminal' | 'stageTracking';

function getCanvasWindowZIndex({
    selected = false,
    focused = false,
    editing = false,
    transformActive = false,
}: {
    selected?: boolean
    focused?: boolean
    editing?: boolean
    transformActive?: boolean
}) {
    if (transformActive) return 80;
    if (editing) return 70;
    if (focused) return 60;
    if (selected) return 50;
    return 1;
}

function CustomControls({
    zoomPercent,
    handToolEnabled,
    onToggleHandTool,
}: {
    zoomPercent: number
    handToolEnabled: boolean
    onToggleHandTool: () => void
}) {
    const { fitView, zoomIn, zoomOut, getViewport, setViewport } = useReactFlow();
    const [isFitted, setIsFitted] = useState(false);
    const prevViewport = useRef<Viewport | null>(null);

    const { selectedPerformerId, focusedPerformerId, setFocusedPerformer, selectedActId, focusedActId, setFocusedAct, editingTarget } = useStudioStore();

    const toggleFitView = useCallback(() => {
        if (isFitted && prevViewport.current) {
            setViewport(prevViewport.current, { duration: 400 });
            setIsFitted(false);
        } else {
            prevViewport.current = getViewport();
            fitView({ duration: 400, padding: 0.1, maxZoom: 1.2 });
            setIsFitted(true);
        }
    }, [isFitted, fitView, getViewport, setViewport]);

    const toggleFocus = useCallback(() => {
        if (editingTarget?.type === 'act') {
            return;
        }
        if (focusedPerformerId || focusedActId) {
            setFocusedPerformer(null);
            setFocusedAct(null);
            setTimeout(() => {
                fitView({ duration: 400, padding: 0.2, maxZoom: 1.2 });
            }, 50);
        } else if (selectedPerformerId) {
            setFocusedPerformer(selectedPerformerId);
            setTimeout(() => {
                fitView({ duration: 400, padding: 0.15, minZoom: 0.9, maxZoom: 1.2, nodes: [{ id: selectedPerformerId }] });
            }, 60);
        } else if (selectedActId) {
            setFocusedAct(selectedActId);
            setTimeout(() => {
                fitView({ duration: 400, padding: 0.15, minZoom: 0.9, maxZoom: 1.2, nodes: [{ id: selectedActId }] });
            }, 60);
        }
    }, [editingTarget, focusedActId, focusedPerformerId, selectedActId, selectedPerformerId, setFocusedAct, setFocusedPerformer, fitView]);

    return (
        <div className="canvas-controls">
            <button className="canvas-controls__btn" onClick={() => zoomIn({ duration: 200 })} title="Zoom In">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </button>
            <button className="canvas-controls__btn" onClick={() => zoomOut({ duration: 200 })} title="Zoom Out">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </button>
            <span className="canvas-controls__zoom">{zoomPercent}%</span>
            <button
                className={`canvas-controls__btn ${handToolEnabled ? 'canvas-controls__btn--active' : ''}`}
                onClick={onToggleHandTool}
                title="Pan tool"
            >
                <Hand size={14} />
            </button>
            {(selectedPerformerId || selectedActId) && editingTarget?.type !== 'act' && (
                <button className="canvas-controls__btn" onClick={toggleFocus} title={(focusedPerformerId || focusedActId) ? "Exit Focus" : selectedActId ? "Focus Flow" : "Focus Runner"}>
                    {(focusedPerformerId || focusedActId) ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
            )}
            <button className="canvas-controls__btn" onClick={toggleFitView} title={isFitted ? "Restore View" : "Fit Bench"}>
                {isFitted ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
        </div>
    );
}

export default function CanvasArea() {
    const {
        performers,
        acts,
        markdownEditors,
        canvasTerminals,
        trackingWindow,
        drafts,
        workingDir,
        createMarkdownEditor,
        actChats,
        actSessionMap,
        actSessions,
        selectedActId,
        focusedActId,
        focusedPerformerId,
        selectedActSessionId,
        selectedMarkdownEditorId,
        editingTarget,
        updatePerformerPosition,
        updatePerformerSize,
        updateMarkdownEditorPosition,
        updateMarkdownEditorSize,
        updateCanvasTerminalPosition,
        updateCanvasTerminalSize,
        updateCanvasTerminalSession,
        removeCanvasTerminal,
        closeTrackingWindow,
        updateTrackingWindowPosition,
        updateTrackingWindowSize,
        updateActMeta,
        updateActBounds,
        addActNode,
        updateActNode,
        updateActNodePosition,
        setActNodeType,
        removeActNode,
        addActEdge,
        updateActEdge,
        removeActEdge,
        selectedPerformerId,
        selectMarkdownEditor,
        selectPerformer,
        selectAct,
        selectActSession,
        setActiveChatPerformer,
        sendActMessage,
        abortAct,
        startNewActSession,
        loadingActId,
        inspectorFocus,
        updatePerformerName,
        setPerformerDanceDeliveryMode,
        setPerformerModel,
        setPerformerModelVariant,
        setPerformerAgentId,
        removePerformerDance,
        removePerformerMcp,
        setInspectorFocus,
        closeEditor,
        canvasModules,
        canvasModuleConnections,
        selectedCanvasModuleId,
        selectCanvasModule,
        updateCanvasModulePosition,
        removeCanvasModule,
        connectCanvasModules,
        disconnectCanvasModules,
    } = useStudioStore();
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [transformTarget, setTransformTarget] = useState<{ id: string; type: CanvasNodeKind } | null>(null);
    const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance<Node> | null>(null);
    const [canvasZoom, setCanvasZoom] = useState(1);
    const [handToolEnabled, setHandToolEnabled] = useState(false);
    const [workAreaSize, setWorkAreaSize] = useState({ width: 0, height: 0 });
    const [draggingFrom, setDraggingFrom] = useState<string | null>(null);
    const [dragCursorPos, setDragCursorPos] = useState<{ x: number; y: number } | null>(null);
    const [hoverTargetId, setHoverTargetId] = useState<string | null>(null);
    const inspectorVisible = !!selectedCanvasModuleId;
    const { active, isOver: isCanvasDropOver, setNodeRef: setCanvasDropRef } = useDroppable({
        id: 'canvas-root-dropzone',
        data: {
            type: 'canvas-root',
        },
    });

    // Prevent Ctrl+wheel / pinch-to-zoom from zooming the browser viewport.
    // Only the canvas should respond to zoom gestures.
    const canvasAreaRef = useRef<HTMLDivElement | null>(null);
    const workAreaRef = useRef<HTMLDivElement | null>(null);
    usePreventBrowserZoom(canvasAreaRef);
    const setCanvasRefs = useCallback((node: HTMLDivElement | null) => {
        canvasAreaRef.current = node;
        setCanvasDropRef(node);
    }, [setCanvasDropRef]);

    useEffect(() => {
        if (!workAreaRef.current) return;
        const element = workAreaRef.current;
        const update = () => {
            setWorkAreaSize({
                width: element.clientWidth,
                height: element.clientHeight,
            });
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const beginModuleDrag = useCallback((
        event: React.MouseEvent,
        moduleId: string,
        current: { x: number; y: number; width: number; height: number },
    ) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startY = event.clientY;
        const bounds = workAreaRef.current?.getBoundingClientRect();

        const onMove = (moveEvent: MouseEvent) => {
            const deltaX = moveEvent.clientX - startX;
            const deltaY = moveEvent.clientY - startY;
            const nextX = current.x + deltaX;
            const nextY = current.y + deltaY;
            if (!bounds) {
                updateCanvasModulePosition(moduleId, nextX, nextY);
                return;
            }
            const clampedX = Math.max(12, Math.min(nextX, bounds.width - current.width - 12));
            const clampedY = Math.max(12, Math.min(nextY, bounds.height - current.height - 12));
            updateCanvasModulePosition(moduleId, clampedX, clampedY);
        };

        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
    }, [updateCanvasModulePosition]);

    const clearTransformTarget = useCallback(() => {
        setTransformTarget(null);
    }, []);

    const activateTransformTarget = useCallback((type: CanvasNodeKind, id: string) => {
        setTransformTarget({ type, id });
    }, []);

    const deactivateTransformTarget = useCallback((type: CanvasNodeKind, id: string) => {
        setTransformTarget((current) => (
            current && current.type === type && current.id === id
                ? null
                : current
        ));
    }, []);

    useEffect(() => {
        if (!transformTarget) {
            return;
        }

        const exists = (
            (transformTarget.type === 'performer' && performers.some((item) => item.id === transformTarget.id))
            || (transformTarget.type === 'actArea' && acts.some((item) => item.id === transformTarget.id))
            || (transformTarget.type === 'markdownEditor' && markdownEditors.some((item) => item.id === transformTarget.id))
            || (transformTarget.type === 'canvasTerminal' && canvasTerminals.some((item) => item.id === transformTarget.id))
            || (transformTarget.type === 'stageTracking' && trackingWindow?.id === transformTarget.id)
        );

        if (!exists) {
            setTransformTarget(null);
        }
    }, [acts, markdownEditors, performers, transformTarget, canvasTerminals, trackingWindow]);

    useEffect(() => {
        const focusNodeId = editingTarget?.type === 'act'
            ? editingTarget.id
            : focusedActId || focusedPerformerId || null;

        if (!reactFlowInstance || !focusNodeId) {
            return;
        }

        const timer = window.setTimeout(() => {
            reactFlowInstance.fitView({
                duration: 250,
                padding: editingTarget?.type === 'act' ? 0.12 : 0.15,
                minZoom: 1,
                maxZoom: 1,
                nodes: [{ id: focusNodeId }],
            });
        }, 80);

        return () => {
            window.clearTimeout(timer);
        };
    }, [editingTarget, focusedActId, focusedPerformerId, reactFlowInstance, nodes.length]);

    // Sync from store to local state when performers change
    useEffect(() => {
        const actNodes = acts.map((act) => {
            const currentSessionId = (act.id === selectedActId ? selectedActSessionId : null) || actSessionMap[act.id] || null;
            const currentSession = currentSessionId
                ? actSessions.find((session) => session.id === currentSessionId) || null
                : null;
            const focusedNodeId = inspectorFocus?.startsWith('act-node:') ? inspectorFocus.slice('act-node:'.length) : null;
            const isActSelected = act.id === selectedActId;
            const isActFocused = focusedActId === act.id;
            const isActTransforming = transformTarget?.type === 'actArea' && transformTarget.id === act.id;
            const isActEditing = editingTarget?.type === 'act' && editingTarget.id === act.id;
            return ({
                id: act.id,
                type: 'actArea',
                position: { x: act.bounds.x, y: act.bounds.y },
                selected: isActSelected,
                draggable: true,
                dragHandle: '.figma-frame__header',
                hidden: act.hidden,
                zIndex: getCanvasWindowZIndex({
                    selected: isActSelected,
                    focused: isActFocused,
                    editing: isActEditing,
                    transformActive: isActTransforming,
                }),
                data: {
                    threadMode: !isActEditing,
                    focused: isActFocused,
                    name: act.name,
                    description: act.description,
                    width: act.bounds.width,
                    height: act.bounds.height,
                    maxIterations: act.maxIterations,
                    sessionTitle: currentSession?.title || null,
                    sessionStatus: currentSession?.status || null,
                    threadMessages: currentSessionId ? (actChats[currentSessionId] || []) : [],
                    runtimeSummary: currentSession?.resumeSummary || null,
                    loading: loadingActId === act.id,
                    entryNodeId: act.entryNodeId,
                    sessionMode: act.sessionMode || 'all_nodes_thread',
                    transformActive: isActTransforming,
                    onActivateTransform: () => activateTransformTarget('actArea', act.id),
                    onDeactivateTransform: () => deactivateTransformTarget('actArea', act.id),
                    editMode: isActEditing,
                    focusedNodeId,
                    onUpdateName: (name: string) => updateActMeta(act.id, { name }),
                    onUpdateDescription: (description: string) => updateActMeta(act.id, { description }),
                    onUpdateMaxIterations: (maxIterations: number) => updateActMeta(act.id, { maxIterations }),
                    onUpdateSessionMode: (sessionMode: 'default' | 'all_nodes_thread') => updateActMeta(act.id, { sessionMode }),
                    onResizeFrame: (width: number, height: number) => updateActBounds(act.id, {
                        width: Math.round(width),
                        height: Math.round(height),
                    }),
                    onFocusNode: (nodeId: string | null) => setInspectorFocus(nodeId ? `act-node:${nodeId}` : null),
                    onAddNode: (type: 'worker' | 'orchestrator' | 'parallel') => addActNode(act.id, type),
                    onAutoArrange: async () => {
                        try {
                            const layout = await computeActAutoLayout(act);
                            useStudioStore.getState().applyActAutoLayout(act.id, layout.positions, layout.bounds);
                        } catch (error) {
                            console.warn('[act-layout] auto arrange failed', error);
                            showToast(coerceStudioApiError(error).message, 'error', {
                                title: 'Auto arrange failed',
                                dedupeKey: `act-layout:${act.id}`,
                            });
                        }
                    },
                    onUpdateNode: (nodeId: string, patch: Record<string, unknown>) => updateActNode(act.id, nodeId, patch),
                    onSetNodeType: (nodeId: string, type: 'worker' | 'orchestrator' | 'parallel') => setActNodeType(act.id, nodeId, type),
                    onRemoveNode: (nodeId: string) => removeActNode(act.id, nodeId),
                    onEditAct: () => useStudioStore.getState().openActEditor(act.id, 'act-structure'),
                    onCloseEdit: () => closeEditor(),
                    onSend: (message: string) => sendActMessage(act.id, message),
                    onStop: () => abortAct(act.id),
                    onNewSession: () => {
                        startNewActSession(act.id);
                        selectActSession(null);
                    },
                    performerDetailsById: Object.fromEntries(
                        performers.map((performer) => [
                            performer.id,
                            {
                                id: performer.id,
                                name: performer.name,
                                talLabel: assetRefLabel(performer.talRef, drafts),
                                danceSummary: danceSummaryLabel(performer.danceRefs, drafts),
                                modelLabel: performer.model?.modelId || null,
                                agentLabel: resolvePerformerAgentId(performer),
                                mcpSummary: performer.mcpServerNames.length ? `${performer.mcpServerNames.length} server${performer.mcpServerNames.length === 1 ? '' : 's'}` : null,
                                planMode: !!performer.planMode,
                                scope: performer.scope,
                            },
                        ]),
                    ),
                    performersById: Object.fromEntries(
                        performers.map((performer) => [performer.id, performer]),
                    ),
                    onCreatePerformerForNode: (nodeId: string, seededAsset?: Record<string, unknown> | null) =>
                        useStudioStore.getState().createActOwnedPerformerForNode(act.id, nodeId, seededAsset || null),
                    onCreateTalDraft: (performerId: string) => createMarkdownEditor('tal', {
                        attachTarget: {
                            performerId,
                            mode: 'tal',
                        },
                    }),
                    onCreateDanceDraft: (performerId: string) => createMarkdownEditor('dance', {
                        attachTarget: {
                            performerId,
                            mode: 'dance-new',
                        },
                    }),
                    onUpdatePerformerName: (performerId: string, name: string) => updatePerformerName(performerId, name),
                    onUpdatePerformerDanceDeliveryMode: (performerId: string, mode: 'auto' | 'tool' | 'inline') => setPerformerDanceDeliveryMode(performerId, mode),
                    onSetPerformerModel: (performerId: string, model: { provider: string; modelId: string } | null) => setPerformerModel(performerId, model),
                    onSetPerformerModelVariant: (performerId: string, variant: string | null) => setPerformerModelVariant(performerId, variant),
                    onSetPerformerAgentId: (performerId: string, agentId: string | null) => setPerformerAgentId(performerId, agentId),
                    onRemovePerformerDance: (performerId: string, danceRefKey: string) => removePerformerDance(performerId, danceRefKey),
                    onRemovePerformerMcp: (performerId: string, serverName: string) => removePerformerMcp(performerId, serverName),
                    edges: act.edges,
                    onAddEdge: () => addActEdge(act.id),
                    onUpdateEdge: (edgeId: string, patch: Record<string, unknown>) => updateActEdge(act.id, edgeId, patch),
                    onNodeMove: (nodeId: string, x: number, y: number) => updateActNodePosition(act.id, nodeId, x, y),
                    onConnectNodes: (from: string, to: string) => addActEdge(act.id, from, to),
                    onRemoveEdge: (edgeId: string) => removeActEdge(act.id, edgeId),
                    onSetEntry: (nodeId: string) => updateActMeta(act.id, { entryNodeId: nodeId }),
                    entryLabel: (() => {
                        const entryNode = act.nodes.find((node) => node.id === act.entryNodeId) || null
                        return entryNode ? resolveActNodeLabel(entryNode as any, performers) : null
                    })(),
                    nodes: act.nodes.map((node) => {
                        const effectiveSession = node.type === 'parallel'
                            ? null
                            : resolveEffectiveActNodeSession(act, node)
                        return {
                            id: node.id,
                            type: node.type,
                            position: node.position,
                            label: resolveActNodeLabel(node, performers),
                            entry: act.entryNodeId === node.id,
                            sessionPolicy: effectiveSession?.policy || null,
                            sessionLifetime: effectiveSession?.lifetime || null,
                            sessionModeOverride: node.type === 'parallel' ? null : !!node.sessionModeOverride,
                            modelVariant: node.type === 'parallel' ? null : (node.modelVariant || null),
                            performerId: node.type === 'parallel' ? null : node.performerId,
                            performerName: node.type === 'parallel'
                                ? null
                                : performers.find((performer) => performer.id === node.performerId)?.name || null,
                            performerSummary: node.type === 'parallel'
                                ? 'Parallel branch node'
                                : (() => {
                                    const performer = performers.find((item) => item.id === node.performerId);
                                    if (!performer) return 'Unassigned performer';
                                    const parts = [
                                        assetRefLabel(performer.talRef, drafts),
                                        danceSummaryLabel(performer.danceRefs, drafts),
                                        performer.model?.modelId || null,
                                    ].filter(Boolean);
                                    return parts.join(' · ') || 'No prompt assets yet';
                                })(),
                        }
                    }),
                } as Record<string, unknown>,
            })
        })
        const performerNodes = performers.map(a => ({
            id: a.id,
            type: 'performer',
            position: a.position,
            selected: a.id === selectedPerformerId,
            dragHandle: '.figma-frame__header',
            hidden: a.hidden,
            zIndex: getCanvasWindowZIndex({
                selected: a.id === selectedPerformerId,
                focused: focusedPerformerId === a.id,
                editing: editingTarget?.type === 'performer' && editingTarget.id === a.id,
                transformActive: transformTarget?.type === 'performer' && transformTarget.id === a.id,
            }),
            data: {
                name: a.name,
                width: a.width,
                height: a.height,
                model: a.model,
                modelLabel: a.model?.modelId || null,
                modelTitle: a.model ? `${a.model.provider}/${a.model.modelId}` : null,
                modelVariant: a.modelVariant || null,
                agentId: a.agentId || null,
                modelConfigured: hasModelConfig(a.model),
                planMode: a.planMode,
                transformActive: transformTarget?.type === 'performer' && transformTarget.id === a.id,
                onActivateTransform: () => activateTransformTarget('performer', a.id),
                onDeactivateTransform: () => deactivateTransformTarget('performer', a.id),
                talLabel: assetRefLabel(a.talRef, drafts),
                danceSummary: danceSummaryLabel(a.danceRefs, drafts),
                mcpSummary: a.mcpServerNames.length ? `${a.mcpServerNames.length} server${a.mcpServerNames.length === 1 ? '' : 's'}` : null,
                editMode: editingTarget?.type === 'performer' && editingTarget.id === a.id,
            } as Record<string, unknown>
        }));
        const markdownEditorNodes = markdownEditors.map((editor) => ({
            id: editor.id,
            type: 'markdownEditor',
            position: editor.position,
            selected: editor.id === selectedMarkdownEditorId,
            dragHandle: '.figma-frame__header',
            hidden: editor.hidden,
            zIndex: getCanvasWindowZIndex({
                selected: editor.id === selectedMarkdownEditorId,
                editing: selectedMarkdownEditorId === editor.id,
                transformActive: transformTarget?.type === 'markdownEditor' && transformTarget.id === editor.id,
            }),
            data: {
                kind: editor.kind,
                draftId: editor.draftId,
                baseline: editor.baseline,
                attachTarget: editor.attachTarget,
                width: editor.width,
                height: editor.height,
                transformActive: transformTarget?.type === 'markdownEditor' && transformTarget.id === editor.id,
                onActivateTransform: () => activateTransformTarget('markdownEditor', editor.id),
                onDeactivateTransform: () => deactivateTransformTarget('markdownEditor', editor.id),
                workingDir,
            } as Record<string, unknown>,
        }));
        const canvasTerminalNodes = canvasTerminals.map((ct) => ({
            id: ct.id,
            type: 'canvasTerminal',
            position: ct.position,
            dragHandle: '.figma-frame__header',
            zIndex: getCanvasWindowZIndex({
                transformActive: transformTarget?.type === 'canvasTerminal' && transformTarget.id === ct.id,
            }),
            data: {
                nodeId: ct.id,
                title: ct.title,
                width: ct.width,
                height: ct.height,
                onClose: () => removeCanvasTerminal(ct.id),
                onResize: (w: number, h: number) => updateCanvasTerminalSize(ct.id, w, h),
                onSessionChange: (sessionId: string | null, connected: boolean) => updateCanvasTerminalSession(ct.id, sessionId, connected),
            } as Record<string, unknown>,
        }));
        const trackingNodes = trackingWindow ? [{
            id: trackingWindow.id,
            type: 'stageTracking',
            position: trackingWindow.position,
            dragHandle: '.figma-frame__header',
            zIndex: getCanvasWindowZIndex({
                transformActive: transformTarget?.type === 'stageTracking' && transformTarget.id === trackingWindow.id,
            }),
            data: {
                title: trackingWindow.title,
                width: trackingWindow.width,
                height: trackingWindow.height,
                onClose: () => closeTrackingWindow(),
                onResize: (w: number, h: number) => updateTrackingWindowSize(w, h),
            } as Record<string, unknown>,
        }] : [];
        setNodes([...actNodes, ...performerNodes, ...markdownEditorNodes, ...canvasTerminalNodes, ...trackingNodes]);
    }, [performers, acts, markdownEditors, canvasTerminals, trackingWindow, drafts, selectedActId, focusedActId, selectedActSessionId, selectedMarkdownEditorId, selectedPerformerId, actChats, actSessionMap, actSessions, loadingActId, setNodes, workingDir, editingTarget, inspectorFocus, transformTarget, activateTransformTarget, deactivateTransformTarget, updateActMeta, setInspectorFocus, addActNode, updateActNode, setActNodeType, removeActNode, closeEditor, updatePerformerName, setPerformerDanceDeliveryMode, setPerformerModel, setPerformerAgentId, removePerformerDance, removePerformerMcp, setActiveChatPerformer, updateActBounds, updateActEdge, updateActNodePosition, addActEdge, removeActEdge, sendActMessage, abortAct, startNewActSession, selectActSession, removeCanvasTerminal, closeTrackingWindow, updateCanvasTerminalSize, updateCanvasTerminalSession, updateTrackingWindowSize]);

    const onNodeDragStop = useCallback(
        (_: any, node: import('@xyflow/react').Node) => {
            if (node.type === 'actArea') {
                updateActBounds(node.id, {
                    x: Math.round(node.position.x),
                    y: Math.round(node.position.y),
                });
                return;
            }

            if (node.type === 'markdownEditor') {
                updateMarkdownEditorPosition(node.id, Math.round(node.position.x), Math.round(node.position.y));
                return;
            }

            if (node.type === 'canvasTerminal') {
                updateCanvasTerminalPosition(node.id, Math.round(node.position.x), Math.round(node.position.y));
                return;
            }
            if (node.type === 'stageTracking') {
                updateTrackingWindowPosition(Math.round(node.position.x), Math.round(node.position.y));
                return;
            }

            updatePerformerPosition(node.id, Math.round(node.position.x), Math.round(node.position.y));
        },
        [updateActBounds, updateMarkdownEditorPosition, updatePerformerPosition, updateCanvasTerminalPosition, updateTrackingWindowPosition]
    );

    const onNodeClick = useCallback(
        (event: React.MouseEvent, node: Node) => {
            const target = event.target as HTMLElement;
            if (target.closest('.canvas-drag-handle--interactive')) {
                return;
            }

            clearTransformTarget();
            if (node.type === 'actArea') {
                if (editingTarget && !(editingTarget.type === 'act' && editingTarget.id === node.id)) {
                    closeEditor();
                }
                selectAct(node.id);
                return;
            }
            if (node.type === 'markdownEditor') {
                const attachPerformerId = (node.data as any)?.attachTarget?.performerId || null;
                const attachedAct = attachPerformerId
                    ? acts.find((act) => act.nodes.some((item) => item.type !== 'parallel' && item.performerId === attachPerformerId)) || null
                    : null;
                if (!attachedAct) {
                    closeEditor();
                }
                selectMarkdownEditor(node.id);
                return;
            }
            if (node.type === 'canvasTerminal') {
                // Just clear other selections — no editor to open
                closeEditor();
                selectPerformer(null);
                selectAct(null);
                selectMarkdownEditor(null);
                return;
            }
            if (node.type === 'stageTracking') {
                closeEditor();
                selectPerformer(null);
                selectAct(null);
                selectMarkdownEditor(null);
                return;
            }
            if (editingTarget && !(editingTarget.type === 'performer' && editingTarget.id === node.id)) {
                closeEditor();
            }
            selectPerformer(node.id);
            setActiveChatPerformer(node.id);
        },
        [acts, clearTransformTarget, closeEditor, editingTarget, selectAct, selectMarkdownEditor, selectPerformer, setActiveChatPerformer]
    );

    const onPaneClick = useCallback(() => {
        clearTransformTarget();
        closeEditor();
        selectPerformer(null);
        selectAct(null);
        selectMarkdownEditor(null);
        selectCanvasModule(null);
        setDraggingFrom(null);
        setDragCursorPos(null);
    }, [clearTransformTarget, closeEditor, selectAct, selectCanvasModule, selectMarkdownEditor, selectPerformer]);

    const handleNodesChange = useCallback((changes: NodeChange<Node>[]) => {
        // Filter out 'select' changes — selection is driven externally by Zustand selectedPerformerId
        const filtered = changes.filter(c => c.type !== 'select');
        onNodesChange(filtered);

        changes.forEach(c => {
            if (c.type === 'dimensions' && c.resizing === false && c.dimensions) {
                const changedNode = nodes.find((node) => node.id === c.id)
                if (changedNode?.type === 'actArea') {
                    updateActBounds(c.id, {
                        width: c.dimensions.width,
                        height: c.dimensions.height,
                    });
                    return;
                }

                if (changedNode?.type === 'markdownEditor') {
                    updateMarkdownEditorSize(c.id, c.dimensions.width, c.dimensions.height);
                    return;
                }

                if (changedNode?.type === 'canvasTerminal') {
                    updateCanvasTerminalSize(c.id, c.dimensions.width, c.dimensions.height);
                    return;
                }
                if (changedNode?.type === 'stageTracking') {
                    updateTrackingWindowSize(c.dimensions.width, c.dimensions.height);
                    return;
                }

                updatePerformerSize(c.id, c.dimensions.width, c.dimensions.height);
            }
        });
    }, [nodes, onNodesChange, updateActBounds, updateMarkdownEditorSize, updatePerformerSize, updateCanvasTerminalSize, updateTrackingWindowSize]);

    const canvasDropLabel = active?.data?.current?.kind === 'act'
        ? 'Drop to import this flow into the current bench'
        : active?.data?.current?.kind === 'performer'
            ? 'Drop to add this runner to the current bench'
            : null;

    useEffect(() => {
        if (!workAreaSize.width || !workAreaSize.height) return;
        canvasModules.forEach((module) => {
            const width = Math.min(module.width, Math.max(320, workAreaSize.width - 24));
            const height = Math.min(module.height, Math.max(220, workAreaSize.height - 120));
            const nextX = Math.max(12, Math.min(module.x, workAreaSize.width - width - 12));
            const nextY = Math.max(72, Math.min(module.y, workAreaSize.height - height - 20));
            if (nextX !== module.x || nextY !== module.y) {
                updateCanvasModulePosition(module.id, nextX, nextY);
            }
        });
    }, [canvasModules, updateCanvasModulePosition, workAreaSize.height, workAreaSize.width]);

    const renderedModules = canvasModules.map((module) => {
        const frameWidth = Math.min(module.width, Math.max(320, workAreaSize.width - 24));
        const frameHeight = Math.min(module.height, Math.max(220, workAreaSize.height - 120));
        const frameLeft = Math.max(12, Math.min(module.x, Math.max(12, workAreaSize.width - frameWidth - 12)));
        const frameTop = Math.max(72, Math.min(module.y, Math.max(72, workAreaSize.height - frameHeight - 20)));
        return {
            ...module,
            frameWidth,
            frameHeight,
            frameLeft,
            frameTop,
        };
    });

    const connectorPaths = canvasModuleConnections.map((connection) => {
        const fromModule = renderedModules.find((module) => module.id === connection.from);
        const toModule = renderedModules.find((module) => module.id === connection.to);
        if (!fromModule || !toModule) return null;
        return {
            id: connection.id,
            from: {
                x: fromModule.frameLeft + fromModule.frameWidth,
                y: fromModule.frameTop + (fromModule.frameHeight * 0.5),
            },
            to: {
                x: toModule.frameLeft,
                y: toModule.frameTop + (toModule.frameHeight * 0.5),
            },
        };
    }).filter(Boolean) as Array<{ id: string; from: { x: number; y: number }; to: { x: number; y: number } }>;

    const renderModuleContent = useCallback((kind: string, moduleId: string) => {
        if (kind === 'stageTracking') {
            return (
                <section className="canvas-inline-card">
                    <div className="canvas-inline-card__header">
                        <div>
                            <span className="canvas-inline-card__eyebrow">변경 추적</span>
                            <strong className="canvas-inline-card__title">Git 변경 사항 모니터링</strong>
                        </div>
                        <button type="button" className="canvas-inline-card__close" onClick={() => removeCanvasModule(moduleId)} title="변경 추적 닫기">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                        </button>
                    </div>
                    <p className="canvas-inline-card__body">커밋되지 않은 파일 변경 사항을 실시간으로 추적합니다.</p>
                </section>
            );
        }
        return null;
    }, [removeCanvasModule]);

    return (
        <div className={`figma-canvas-area ${handToolEnabled ? 'hand-mode' : ''}`} ref={setCanvasRefs}>
            <div
                className={`canvas-work-area ${inspectorVisible ? 'has-inspector' : ''}`}
                ref={workAreaRef}
                onMouseMove={draggingFrom ? (e) => {
                    const bounds = workAreaRef.current?.getBoundingClientRect();
                    if (bounds) setDragCursorPos({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
                } : undefined}
                onMouseUp={draggingFrom ? () => { setDraggingFrom(null); setDragCursorPos(null); setHoverTargetId(null); } : undefined}
            >
            <div className="canvas-top-right-bar">
                <StageToolbar />
            </div>
            {(connectorPaths.length > 0 || (draggingFrom && dragCursorPos)) ? (
                <svg
                    className="canvas-connector-layer"
                    width={workAreaSize.width || 0}
                    height={workAreaSize.height || 0}
                    aria-hidden="true"
                    style={{ pointerEvents: draggingFrom ? 'none' : undefined }}
                    onMouseMove={draggingFrom ? (e) => {
                        const bounds = workAreaRef.current?.getBoundingClientRect();
                        if (bounds) setDragCursorPos({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
                    } : undefined}
                    onMouseUp={draggingFrom ? () => { setDraggingFrom(null); setDragCursorPos(null); } : undefined}
                >
                    {connectorPaths.map((connector) => {
                        const controlX = (connector.from.x + connector.to.x) / 2;
                        const path = `M ${connector.from.x} ${connector.from.y} C ${controlX} ${connector.from.y}, ${controlX} ${connector.to.y}, ${connector.to.x} ${connector.to.y}`;
                        return (
                            <g key={connector.id} onClick={() => disconnectCanvasModules(connector.id)}>
                                <path d={path} className="canvas-connector-layer__path" />
                                <circle cx={connector.from.x} cy={connector.from.y} r="5" className="canvas-connector-layer__dot" />
                                <circle cx={connector.to.x} cy={connector.to.y} r="5" className="canvas-connector-layer__dot" />
                            </g>
                        );
                    })}
                    {(() => {
                        if (!draggingFrom || !dragCursorPos) return null;
                        const draggingModule = renderedModules.find((m) => m.id === draggingFrom);
                        if (!draggingModule) return null;
                        const fx = draggingModule.frameLeft + draggingModule.frameWidth;
                        const fy = draggingModule.frameTop + draggingModule.frameHeight * 0.5;
                        const tx = dragCursorPos.x;
                        const ty = dragCursorPos.y;
                        const controlX = (fx + tx) / 2;
                        const previewPath = `M ${fx} ${fy} C ${controlX} ${fy}, ${controlX} ${ty}, ${tx} ${ty}`;
                        return <path d={previewPath} className="canvas-connector-layer__preview" />;
                    })()}
                </svg>
            ) : null}
            {renderedModules.map((module) => {
                const { frameWidth, frameHeight, frameLeft, frameTop } = module;
                return (
                <div
                    key={module.id}
                    className={`canvas-module-shell ${selectedCanvasModuleId === module.id ? 'is-selected' : ''}`}
                    style={{
                        left: frameLeft,
                        top: frameTop,
                        width: frameWidth,
                        height: frameHeight,
                        transform: `scale(${canvasZoom})`,
                        transformOrigin: 'top left',
                    }}
                    onMouseDown={() => selectCanvasModule(module.id)}
                >
                    <div
                        className="canvas-module-shell__body"
                        onMouseDown={handToolEnabled ? (event) => beginModuleDrag(event, module.id, { x: frameLeft, y: frameTop, width: frameWidth, height: frameHeight }) : undefined}
                    >
                        {module.kind === 'testBench' ? <TestCaseWorkbenchPanel moduleId={module.id} onClose={() => removeCanvasModule(module.id)} />
                            : module.kind === 'testRunner' ? <RunningTerminalSurface moduleId={module.id} onClose={() => removeCanvasModule(module.id)} />
                                : module.kind === 'deviceConnection' ? <DeviceConnectionModule moduleId={module.id} onClose={() => removeCanvasModule(module.id)} />
                                    : renderModuleContent(module.kind, module.id)}
                        {module.kind === 'deviceConnection' || module.kind === 'testBench' ? (
                            <button
                                type="button"
                                className={`canvas-module-handle canvas-module-handle--output ${draggingFrom === module.id ? 'is-active' : ''}`}
                                onMouseDown={(event) => {
                                    event.stopPropagation();
                                    event.preventDefault();
                                    const bounds = workAreaRef.current?.getBoundingClientRect();
                                    if (bounds) setDragCursorPos({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
                                    setDraggingFrom(module.id);
                                }}
                                title="Drag to connect"
                            />
                        ) : null}
                        {module.kind === 'testBench' || module.kind === 'testRunner' ? (
                            <button
                                type="button"
                                className={`canvas-module-handle canvas-module-handle--input ${hoverTargetId === module.id && draggingFrom ? 'is-hover' : ''}`}
                                onMouseEnter={() => setHoverTargetId(module.id)}
                                onMouseLeave={() => setHoverTargetId(null)}
                                onMouseUp={(event) => {
                                    event.stopPropagation();
                                    if (!draggingFrom) return;
                                    const verdict = connectCanvasModules(draggingFrom, module.id);
                                    if (!verdict.ok) {
                                        showToast(verdict.reason || '연결할 수 없는 노드입니다.', 'warning', {
                                            title: 'Canvas connection',
                                            dedupeKey: `canvas-connection:${draggingFrom}:${module.id}`,
                                        });
                                    }
                                    setDraggingFrom(null);
                                    setDragCursorPos(null);
                                    setHoverTargetId(null);
                                }}
                                title="Drop to connect"
                            />
                        ) : null}
                    </div>
                </div>
            )})}
            <div className="canvas-bottom-center-bar">
                <CustomControls
                    zoomPercent={Math.round(canvasZoom * 100)}
                    handToolEnabled={handToolEnabled}
                    onToggleHandTool={() => setHandToolEnabled((current) => !current)}
                />
                <div className="canvas-bottom-center-bar__island">
                    <CenterStatusIsland />
                </div>
            </div>
            </div>
            {inspectorVisible ? <ModuleInspectorPanel /> : null}
            {canvasDropLabel && (
                <div className={`canvas-drop-overlay ${isCanvasDropOver ? 'is-active' : ''}`}>
                    <div className="canvas-drop-overlay__card">
                        <div className="canvas-drop-overlay__title">Bench drop target</div>
                        <div className="canvas-drop-overlay__body">{canvasDropLabel}</div>
                    </div>
                </div>
            )}
            <ReactFlow
                nodes={nodes}
                edges={[]}
                onInit={setReactFlowInstance}
                onMove={(_, viewport) => setCanvasZoom(viewport.zoom)}
                onNodesChange={handleNodesChange}
                onNodeDragStop={onNodeDragStop}
                onNodeClick={onNodeClick}
                onPaneClick={onPaneClick}
                nodeTypes={nodeTypes}
                panOnDrag={handToolEnabled ? [1] : false}
                nodesDraggable={!handToolEnabled}
                zoomOnScroll
                minZoom={0.35}
                maxZoom={2.5}
                multiSelectionKeyCode={null}
                selectionKeyCode={null}
                proOptions={{ hideAttribution: true }}
                fitView
                fitViewOptions={{ maxZoom: 1.2, padding: 0.2 }}
            >
                <Background color="var(--border-strong)" gap={16} size={1} />
            </ReactFlow>
        </div>
    );
}
