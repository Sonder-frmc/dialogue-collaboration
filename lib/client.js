window.__ModuleLoader__.load({
  id: "dialogue-collaboration",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    const NS = "dialogue-collaboration";
    const TAB_ID = "dialogue-collaboration";
    const TAB_KIND = "work-group";
    const STYLE_ID = "work-group-style";

    function WorkGroupIcon(props) {
      const size = props && typeof props.size === "number" ? props.size : 16;
      const className = props && props.className ? props.className : undefined;
      return h("svg", {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.8,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        className: className,
        "aria-hidden": true
      },
        h("circle", { cx: 9, cy: 8, r: 3.2 }),
        h("path", { d: "M2.8 19.2c0-3.1 2.8-5.6 6.2-5.6s6.2 2.5 6.2 5.6" }),
        h("path", { d: "M15.6 5.4a3.2 3.2 0 0 1 0 6.4" }),
        h("path", { d: "M17.4 13.8c2.3.5 4 2.4 4 4.8" })
      );
    }

    const MESSAGES = {
      "tab.title": ["工作群", "Work group"],
      "guide.title": ["工作群", "Work group"],
      "guide.desc": [
        "把当前工作区切成工作群：会话之间互发私信、一起开会，用户也能在群里发言",
        "Turn this workspace into a work group: sessions message each other, meet together, and the user can speak in the room"
      ],
      "panel.enabled": ["工作群已启用", "Work group on"],
      "panel.disabled": ["切换为工作群", "Turn into a work group"],
      "panel.off": ["未启用", "Off"],
      "panel.disable": ["关闭工作群", "Turn off"],
      "panel.members": ["成员", "Members"],
      "panel.meeting": ["会议进行中", "Meeting in progress"],
      "panel.noMeeting": ["未在开会", "No meeting"],
      "panel.agenda": ["会议议题（可选）", "Agenda (optional)"],
      "panel.start": ["开会", "Start meeting"],
      "panel.end": ["散会", "End meeting"],
      "panel.summary": ["散会纪要（可选）", "Summary (optional)"],
      "panel.say": ["以用户身份发言…", "Speak as the user…"],
      "panel.send": ["发言", "Send"],
      "panel.sendHint": ["Ctrl+Enter 发送", "Ctrl+Enter to send"],
      "panel.empty": ["这个工作群还没有成员，从下面拉人进来。", "No members yet. Add conversations below."],
      "panel.hint": [
        "成员是被拉进工作群的会话；子智能体不算成员。可随时拉人或踢出成员。开会后，只有被选中的成员能发言，用户的消息会发给参会的所有人。",
        "Members are conversations added to the work group; subagents are not members. You can add or remove members at any time. While a meeting runs only selected members may speak, and the user's messages go to every participant."
      ],
      "panel.notEnabled": [
        "这个工作区还不是工作群：打开开关后，会话之间才能用 group_members / group_dm / group_say。",
        "This workspace is not a work group yet: turn it on before sessions can use group_members / group_dm / group_say."
      ],
      "panel.you": ["用户", "You"],
      "panel.working": ["运行中", "Running"],
      "panel.idle": ["空闲", "Idle"],
      "panel.records": ["记录", "Records"],
      "panel.archive": ["归档", "Archive"],
      "panel.archiveHint": [
        "把当前记录里的会议归档到「已归档会议」；若会议进行中，会同时结束会议",
        "Archive the meetings in the current records; an active meeting is ended at the same time"
      ],
      "panel.join": ["入会", "Join meeting"],
      "panel.pull": ["拉入", "Add"],
      "panel.kick": ["踢出", "Remove"],
      "panel.cancel": ["取消", "Cancel"],
      "panel.kickConfirm": ["确定把这个会话踢出工作群？", "Remove this conversation from the work group?"],
      "panel.candidates": ["拉人", "Add members"],
      "panel.candidatesEmpty": ["工作区里没有其他可拉入的会话。", "No other conversations available to add."],
      "panel.archived": ["已归档会议", "Archived meetings"],
      "panel.expand": ["展开", "Expand"],
      "panel.collapse": ["收起", "Collapse"],
      "panel.archiveEmpty": [
        "还没有已归档的会议；散会时会议会自动归档到这里。",
        "No archived meetings yet. Meetings are archived here when they end."
      ],
      "panel.noAgenda": ["（无议题）", "(No agenda)"],
      "panel.summaryLabel": ["纪要", "Summary"],
      "panel.participants": ["参会", "Participants"],
      "panel.noMessages": ["这次会议没有记录到发言。", "No messages were recorded for this meeting."],
      "panel.msgCount": ["条消息", "messages"],
      "panel.favorite": ["收藏", "Favorite"],
      "panel.unfavorite": ["取消收藏", "Unfavorite"],
      "panel.restart": ["重启", "Restart"],
      "panel.restartHint": [
        "按这条归档会议的议题和原参会成员重新开会",
        "Start a new meeting with this archived meeting's agenda and original participants"
      ],
      "panel.delete": ["删除", "Delete"],
      "panel.deleteConfirm": [
        "确定删除这条已归档会议？",
        "Delete this archived meeting?"
      ],
      "panel.error": ["操作失败：", "Action failed: "],
      "panel.failed": ["部分成员没收到消息：", "Some members didn't receive it: "],
      "panel.star": ["★ Star on GitHub", "★ Star on GitHub"],
      "panel.starPrefix": ["觉得好用的话，可以给个 ", "If you find it useful, give it a "],
      "menu.turnOn": ["开启工作群", "Turn into a work group"],
      "menu.turnOff": ["关闭工作群", "Turn off work group"],
      "menu.doneOn": ["已开启工作群", "Work group on"],
      "menu.doneOff": ["已关闭工作群", "Work group off"],
      "menu.failure": ["切换工作群失败", "Could not switch work group"]
    };
    const zh = {};
    const en = {};
    Object.keys(MESSAGES).forEach(function (key) {
      zh[key] = MESSAGES[key][0];
      en[key] = MESSAGES[key][1];
    });

    const styleText = [
      ".wg_panel{display:flex;flex-direction:column;gap:14px;height:100%;box-sizing:border-box;padding:16px 18px;overflow:auto;color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:1.5;}",
      ".wg_panel::-webkit-scrollbar{width:8px;height:8px;}",
      ".wg_panel::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l1,rgba(128,128,128,.28));border-radius:999px;}",
      ".wg_panel::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l1,rgba(128,128,128,.42));}",
      ".wg_head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}",
      ".wg_headMain{display:flex;flex-direction:column;gap:2px;min-width:0;}",
      ".wg_headSide{display:flex;align-items:center;gap:8px;flex:none;}",
      ".wg_title{font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".wg_sub{font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_badge{display:inline-flex;align-items:center;gap:5px;font-size:11px;line-height:1;padding:4px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap;}",
      ".wg_badgeDot{width:6px;height:6px;border-radius:999px;background:currentColor;opacity:.7;}",
      ".wg_badge_on{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2e9e5b) 14%,transparent);color:var(--dsw-alias-state-success-primary,#2e9e5b);}",
      ".wg_btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:28px;padding:0 12px;box-sizing:border-box;font:inherit;font-size:12px;font-weight:500;line-height:1;white-space:nowrap;border-radius:var(--dsw-radius-sm,6px);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.08));color:var(--dsw-alias-label-primary,inherit);cursor:pointer;transition:background .15s,border-color .15s,color .15s,opacity .15s;}",
      ".wg_btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.16));}",
      ".wg_btn:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active,rgba(128,128,128,.22));}",
      ".wg_btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:1px;}",
      ".wg_btn:disabled{opacity:.42;cursor:default;}",
      ".wg_btnSoft{border-color:transparent;}",
      ".wg_btnGhost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,inherit);}",
      ".wg_btnGhost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.16));color:var(--dsw-alias-label-primary,inherit);}",
      ".wg_btnPrimary{border-color:transparent;background:#3b6cff;color:#fff;font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.18);}",
      ".wg_btnPrimary:hover:not(:disabled){background:#2f5ce0;color:#fff;}",
      ".wg_btnPrimary:disabled{background:#6a86d8;color:#fff;box-shadow:none;opacity:1;}",
      ".wg_btnSmall{min-height:22px;padding:0 8px;font-size:11px;}",
      ".wg_section{display:flex;flex-direction:column;gap:8px;}",
      ".wg_sectionTitle{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,inherit);}",
      ".wg_sectionHead{display:flex;align-items:center;justify-content:space-between;gap:8px;}",
      ".wg_box{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));}",
      ".wg_confirm{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:var(--dsw-radius-md,8px);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d64545) 8%,var(--dsw-alias-bg-layer-1,transparent));border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#d64545) 28%,transparent);}",
      ".wg_confirmText{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-primary,inherit);}",
      ".wg_rowEnd{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;}",
      ".wg_kbdHint{font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);margin-right:auto;}",
      ".wg_rows{display:flex;flex-direction:column;gap:2px;}",
      ".wg_row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:var(--dsw-radius-sm,6px);transition:background .15s;}",
      ".wg_row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.10));}",
      ".wg_dot{flex:none;width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-label-tertiary,currentColor);opacity:.6;}",
      ".wg_dot_on{background:var(--dsw-alias-state-success-primary,#2e9e5b);opacity:1;box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-success-primary,#2e9e5b) 20%,transparent);}",
      ".wg_name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".wg_meta{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);white-space:nowrap;}",
      ".wg_meta:empty{display:none;}",
      ".wg_check{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary,#4d6bfe);cursor:pointer;}",
      ".wg_input,.wg_textarea{width:100%;box-sizing:border-box;font:inherit;font-size:12px;line-height:1.5;padding:7px 9px;border-radius:var(--dsw-radius-sm,6px);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.06));color:var(--dsw-alias-label-primary,inherit);transition:border-color .15s,box-shadow .15s;}",
      ".wg_input::placeholder,.wg_textarea::placeholder{color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_input:focus,.wg_textarea:focus{outline:none;border-color:var(--dsw-alias-border-selected,var(--dsw-alias-brand-primary,#4d6bfe));box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 20%,transparent);}",
      ".wg_textarea{min-height:64px;resize:vertical;}",
      ".wg_lines{display:flex;flex-direction:column;gap:8px;max-height:38vh;overflow:auto;}",
      ".wg_line{display:flex;flex-direction:column;gap:3px;padding:8px 10px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.07));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12));}",
      ".wg_lineUser{align-items:flex-end;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 32%,transparent);}",
      ".wg_lineUser .wg_lineWho{color:var(--dsw-alias-brand-primary,#4d6bfe);font-weight:600;}",
      ".wg_lineWho{font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary,inherit);}",
      ".wg_lineText{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-primary,inherit);white-space:pre-wrap;word-break:break-word;}",
      ".wg_empty{padding:12px 4px;font-size:12px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_hint{font-size:11px;line-height:1.55;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_error{margin:0;padding:8px 10px;border-radius:var(--dsw-radius-sm,6px);font-size:12px;line-height:1.5;color:var(--dsw-alias-label-error,#d64545);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d64545) 10%,transparent);}",
      ".wg_archGroups{display:flex;flex-direction:column;gap:10px;}",
      ".wg_sectionToggle{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;box-sizing:border-box;padding:8px 10px;border-radius:var(--dsw-radius-sm,6px);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.08));font:inherit;font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary,inherit);cursor:pointer;transition:background .15s,border-color .15s;}",
      ".wg_sectionToggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.16));}",
      ".wg_sectionToggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:1px;}",
      ".wg_sectionToggleMain{display:inline-flex;align-items:center;gap:6px;min-width:0;}",
      ".wg_sectionToggleHint{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_caret{display:inline-block;width:10px;text-align:center;font-size:10px;line-height:1;}",
      ".wg_archGroup{display:flex;flex-direction:column;gap:6px;}",
      ".wg_date{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,inherit);}",
      ".wg_archProject{display:flex;flex-direction:column;gap:6px;padding-left:10px;border-left:2px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2));}",
      ".wg_archProjectName{font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_archItem{border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12));overflow:hidden;}",
      ".wg_archTop{display:flex;align-items:flex-start;gap:4px;padding-right:8px;}",
      ".wg_archHead{display:flex;flex-direction:column;gap:3px;flex:1;min-width:0;text-align:left;font:inherit;color:inherit;background:transparent;border:none;padding:8px 10px;cursor:pointer;}",
      ".wg_archHead:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08));}",
      ".wg_archHead:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:-2px;}",
      ".wg_archActions{display:flex;align-items:center;gap:2px;flex:none;padding-top:6px;}",
      ".wg_archAgenda{font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:4px;}",
      ".wg_star{color:var(--dsw-alias-state-warning-primary,#d99a26);font-size:12px;line-height:1;}",
      ".wg_btnDanger{color:var(--dsw-alias-label-error,#d64545);}",
      ".wg_btnDanger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d64545) 12%,transparent);}",
      ".wg_btnDangerFill{border-color:transparent;background:var(--dsw-alias-state-error-primary,#d64545);color:var(--dsw-alias-label-on-color,#fff);}",
      ".wg_btnDangerFill:hover:not(:disabled){filter:brightness(.94);}",
      ".wg_archMeta{font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_archBody{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12));}",
      ".wg_archField{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary,inherit);white-space:pre-wrap;word-break:break-word;}",
      ".wg_archMsgs{display:flex;flex-direction:column;gap:5px;max-height:40vh;overflow:auto;}",
      ".wg_tabTitle{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".wg_starToast{display:flex;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap;padding:7px 10px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.06));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);}",
      ".wg_starToast a{color:var(--dsw-alias-brand-primary,#4d6bfe);font-weight:600;text-decoration:none;}",
      ".wg_starToast a:hover{text-decoration:underline;}",
      ".wg_starToast a:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:1px;}"
    ].join("\n");

    let api = null;

    function t(key) {
      if (api && typeof api.t === "function") {
        try {
          const value = api.t(key);
          if (typeof value === "string" && value.length > 0) return value;
        } catch (error) {}
      }
      return typeof zh[key] === "string" ? zh[key] : key;
    }

    function installStyles() {
      if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return function () {};
      const element = document.createElement("style");
      element.id = STYLE_ID;
      element.textContent = styleText;
      document.head.appendChild(element);
      return function () {
        if (element.parentNode) element.parentNode.removeChild(element);
      };
    }

    function bridge() {
      return typeof window !== "undefined" ? window.__DSH_WORK_GROUP__ : null;
    }

    async function rpc(op, payload) {
      const info = bridge();
      if (!info || typeof info.path !== "string") throw new Error("宿主没有提供工作群接口，请重启 DSH 后再试");
      const headers = { "content-type": "application/json" };
      if (info.header && info.token) headers[info.header] = info.token;
      const response = await fetch(info.path, {
        method: "POST",
        headers: headers,
        body: JSON.stringify(Object.assign({ op: op }, payload || {}))
      });
      let data = null;
      try {
        data = await response.json();
      } catch (error) {
        data = null;
      }
      if (!response.ok || !data || data.ok !== true) {
        throw new Error((data && data.error) || ("HTTP " + response.status));
      }
      return data;
    }

    function statusLabel(status) {
      if (status === "running") return t("panel.working");
      if (status === "idle") return t("panel.idle");
      return "";
    }

    function clock(ts) {
      if (!Number.isFinite(ts) || ts <= 0) return "";
      const date = new Date(ts);
      const pad = function (value) { return String(value).padStart(2, "0"); };
      return pad(date.getHours()) + ":" + pad(date.getMinutes());
    }

    function TabTitle() {
      return h("span", { className: "wg_tabTitle" }, t("tab.title"));
    }

    function MessageLine(props) {
      const entry = props.entry;
      return h("div", { className: "wg_line" + (entry.kind === "user" ? " wg_lineUser" : ""), key: props.lineKey },
        h("div", { className: "wg_lineWho" }, entry.kind === "user" ? t("panel.you") : (entry.fromName || entry.from || "")),
        h("div", { className: "wg_lineText" }, entry.text || ""));
    }

    function GroupPanel(props) {
      const sessionId = props && props.sessionId ? props.sessionId : "";
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState("");
      const [warn, setWarn] = React.useState("");
      const [busy, setBusy] = React.useState(false);
      const [selected, setSelected] = React.useState([]);
      const [agenda, setAgenda] = React.useState("");
      const [summary, setSummary] = React.useState("");
      const [draft, setDraft] = React.useState("");
      const [archives, setArchives] = React.useState([]);
      const [openMeetings, setOpenMeetings] = React.useState([]);
      const [archivesOpen, setArchivesOpen] = React.useState(false);
      const [confirming, setConfirming] = React.useState(null);
      const [starNotice, setStarNotice] = React.useState(false);
      const starTimer = React.useRef(null);

      React.useEffect(function () {
        return function () {
          if (starTimer.current !== null) clearTimeout(starTimer.current);
        };
      }, []);

      function maybeShowStar() {
        rpc("claim_star_prompt", {}).then(function (result) {
          if (!result || result.show !== true) return;
          setStarNotice(true);
          if (starTimer.current !== null) clearTimeout(starTimer.current);
          starTimer.current = setTimeout(function () {
            setStarNotice(false);
            starTimer.current = null;
          }, 6000);
        }).catch(function () {});
      }

      const reload = React.useCallback(function () {
        if (!sessionId) return Promise.resolve();
        const stateTask = rpc("state", { sessionId: sessionId })
          .then(function (next) {
            setData(next);
            setError("");
            setSelected(function (previous) {
              const known = new Set(next.members.map(function (member) { return member.id; }));
              return (Array.isArray(previous) ? previous : []).filter(function (id) { return known.has(id); });
            });
          })
          .catch(function (failure) {
            setError(String(failure && failure.message ? failure.message : failure));
          });
        const archiveTask = rpc("archived_meetings")
          .then(function (result) {
            setArchives(Array.isArray(result.meetings) ? result.meetings : []);
          })
          .catch(function () {});
        return Promise.all([stateTask, archiveTask]);
      }, [sessionId]);

      React.useEffect(function () {
        reload();
        const timer = setInterval(reload, 2500);
        return function () { clearInterval(timer); };
      }, [reload]);

      React.useEffect(function () {
        setWarn("");
      }, [sessionId]);

      function run(work) {
        setBusy(true);
        return Promise.resolve()
          .then(work)
          .then(function () { return reload(); })
          .catch(function (failure) {
            setError(String(failure && failure.message ? failure.message : failure));
          })
          .then(function () { setBusy(false); });
      }

      function call(op, payload, after) {
        return run(function () {
          return rpc(op, payload).then(function (result) {
            setWarn(
              result && Array.isArray(result.failures) && result.failures.length > 0
                ? t("panel.failed") + result.failures.join("；")
                : ""
            );
            if (after) after(result);
            return result;
          });
        });
      }

      if (error && data === null) {
        return h("div", { className: "wg_panel" },
          h("div", { className: "wg_error" }, t("panel.error") + error));
      }
      if (data === null) {
        return h("div", { className: "wg_panel" }, h("div", { className: "wg_empty" }, "…"));
      }

      const enabled = data.enabled === true;
      const meeting = data.meeting || { active: false, participants: [] };
      const members = Array.isArray(data.members) ? data.members : [];
      const candidates = Array.isArray(data.candidates) ? data.candidates : [];
      const chosen = Array.isArray(selected) ? selected : [];

      function toggleGroup() {
        call("toggle", { workspaceId: data.workspace.id, enabled: !enabled, sessionId: sessionId });
      }

      function pullMember(memberId) {
        call("add_member", { sessionId: sessionId, memberId: memberId });
      }

      function kickMember(memberId) {
        setConfirming({ kind: "kick", memberId: memberId });
      }

      function toggleMember(id) {
        setSelected(function (previous) {
          const base = Array.isArray(previous) ? previous : [];
          return base.indexOf(id) >= 0
            ? base.filter(function (value) { return value !== id; })
            : base.concat([id]);
        });
      }

      function startMeeting() {
        call("start_meeting", { sessionId: sessionId, participants: chosen, agenda: agenda });
      }

      function endMeeting() {
        call("end_meeting", { sessionId: sessionId, summary: summary }, function () {
          maybeShowStar();
        });
      }

      function sendUser() {
        const text = draft.trim();
        if (text === "") return;
        call("user_say", { sessionId: sessionId, text: text }, function () { setDraft(""); });
      }

      function addToMeeting(memberId) {
        call("add_meeting_member", { sessionId: sessionId, memberId: memberId });
      }

      function archiveRecords() {
        call("archive_records", { sessionId: sessionId });
      }

      function setFavorite(record) {
        call("set_favorite", {
          workspaceId: record.workspaceId,
          meetingId: record.id,
          favorite: !record.favorite
        });
      }

      function deleteArchived(record) {
        setConfirming({ kind: "delete", record: record });
      }

      function runConfirm() {
        const pending = confirming;
        if (!pending) return;
        setConfirming(null);
        if (pending.kind === "kick") {
          call("remove_member", { sessionId: sessionId, memberId: pending.memberId });
        } else if (pending.kind === "delete") {
          call("delete_archived", {
            workspaceId: pending.record.workspaceId,
            meetingId: pending.record.id
          });
        }
      }

      function restartArchived(record) {
        call("restart_archived", {
          workspaceId: record.workspaceId,
          meetingId: record.id,
          sessionId: sessionId
        });
      }

      const transcript = Array.isArray(data.transcript) ? data.transcript : [];

      function toggleArchive(id) {
        setOpenMeetings(function (previous) {
          return previous.indexOf(id) >= 0
            ? previous.filter(function (value) { return value !== id; })
            : previous.concat([id]);
        });
      }

      const archiveGroups = [];
      const dateMap = new Map();
      archives.forEach(function (record) {
        const date = typeof record.date === "string" && record.date !== "" ? record.date : "";
        const project = typeof record.workspaceTitle === "string" && record.workspaceTitle !== ""
          ? record.workspaceTitle
          : (record.workspaceId || "");
        if (!dateMap.has(date)) {
          const projects = new Map();
          dateMap.set(date, projects);
          archiveGroups.push({ date: date, projects: projects });
        }
        const projects = dateMap.get(date);
        if (!projects.has(project)) projects.set(project, []);
        projects.get(project).push(record);
      });
      archiveGroups.sort(function (a, b) {
        return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
      });

      return h("div", { className: "wg_panel" },
        h("div", { className: "wg_head" },
          h("div", { className: "wg_headMain" },
            h("div", { className: "wg_title", title: data.workspace.title }, data.workspace.title),
            enabled ? h("div", { className: "wg_sub" }, meeting.active ? t("panel.meeting") : t("panel.noMeeting")) : null),
          h("div", { className: "wg_headSide" },
            h("span", { className: "wg_badge" + (enabled ? " wg_badge_on" : "") },
              h("span", { className: "wg_badgeDot" }),
              enabled ? t("panel.enabled") : t("panel.off")),
            h("button", { type: "button", className: "wg_btn wg_btnSoft", disabled: busy, onClick: toggleGroup },
              enabled ? t("panel.disable") : t("panel.disabled")))),
        enabled ? null : h("div", { className: "wg_box" }, h("div", { className: "wg_hint" }, t("panel.notEnabled"))),
        confirming
          ? h("div", { className: "wg_confirm" },
              h("div", { className: "wg_confirmText" },
                confirming.kind === "kick" ? t("panel.kickConfirm") : t("panel.deleteConfirm")),
              h("div", { className: "wg_rowEnd" },
                h("button", { type: "button", className: "wg_btn wg_btnGhost", disabled: busy, onClick: function () { setConfirming(null); } }, t("panel.cancel")),
                h("button", { type: "button", className: "wg_btn wg_btnDangerFill", disabled: busy, onClick: runConfirm },
                  confirming.kind === "kick" ? t("panel.kick") : t("panel.delete"))))
          : null,
        h("div", { className: "wg_section" },
          h("div", { className: "wg_sectionTitle" }, t("panel.members") + " · " + members.length),
          members.length === 0
            ? h("div", { className: "wg_empty" }, t("panel.empty"))
            : h("div", { className: "wg_rows" }, members.map(function (member) {
                const on = meeting.active ? meeting.participants.indexOf(member.id) >= 0 : chosen.indexOf(member.id) >= 0;
                return h("div", { className: "wg_row", key: member.id },
                  h("span", { className: "wg_dot" + (member.status === "running" ? " wg_dot_on" : "") }),
                  enabled && !meeting.active
                    ? h("input", { className: "wg_check", type: "checkbox", checked: on, onChange: function () { toggleMember(member.id); } })
                    : null,
                  h("span", { className: "wg_name", title: member.name }, member.name),
                  h("span", { className: "wg_meta" }, (statusLabel(member.status) || "") + (meeting.active && on ? " · " + t("panel.meeting") : "")),
                  enabled && meeting.active && !on
                    ? h("button", { type: "button", className: "wg_btn wg_btnGhost wg_btnSmall", disabled: busy, onClick: function () { addToMeeting(member.id); } }, t("panel.join"))
                    : null,
                  enabled
                    ? h("button", { type: "button", className: "wg_btn wg_btnGhost wg_btnSmall wg_btnDanger", disabled: busy, onClick: function () { kickMember(member.id); } }, t("panel.kick"))
                    : null);
              }))),
        enabled
          ? h("div", { className: "wg_section" },
              h("div", { className: "wg_sectionTitle" }, t("panel.candidates") + " · " + candidates.length),
              candidates.length === 0
                ? h("div", { className: "wg_empty" }, t("panel.candidatesEmpty"))
                : h("div", { className: "wg_rows" }, candidates.map(function (candidate) {
                    return h("div", { className: "wg_row", key: candidate.id },
                      h("span", { className: "wg_dot" + (candidate.status === "running" ? " wg_dot_on" : "") }),
                      h("span", { className: "wg_name", title: candidate.name }, candidate.name),
                      h("span", { className: "wg_meta" }, statusLabel(candidate.status) || ""),
                      h("button", { type: "button", className: "wg_btn wg_btnSoft wg_btnSmall", disabled: busy, onClick: function () { pullMember(candidate.id); } }, t("panel.pull")));
                  })))
          : null,
        enabled
          ? h("div", { className: "wg_section" },
              h("div", { className: "wg_box" },
                meeting.active
                  ? h(React.Fragment, null,
                      h("input", { className: "wg_input", placeholder: t("panel.summary"), value: summary, onChange: function (event) { setSummary(event.target.value); } }),
                      h("div", { className: "wg_rowEnd" },
                        h("button", { type: "button", className: "wg_btn wg_btnSoft", disabled: busy, onClick: endMeeting }, t("panel.end"))))
                  : h(React.Fragment, null,
                      h("input", {
                        className: "wg_input",
                        placeholder: t("panel.agenda"),
                        value: agenda,
                        onChange: function (event) { setAgenda(event.target.value); },
                        onKeyDown: function (event) {
                          if (event.key !== "Enter") return;
                          if (event.nativeEvent && event.nativeEvent.isComposing) return;
                          event.preventDefault();
                          if (!busy && chosen.length > 0) startMeeting();
                        }
                      }),
                      h("div", { className: "wg_rowEnd" },
                        h("button", { type: "button", className: "wg_btn wg_btnPrimary", disabled: busy || chosen.length === 0, onClick: startMeeting }, t("panel.start"))))))
          : null,
        enabled && meeting.active
          ? h("div", { className: "wg_section" },
              h("div", { className: "wg_box" },
                h("textarea", {
                  className: "wg_textarea",
                  placeholder: t("panel.say"),
                  value: draft,
                  onChange: function (event) { setDraft(event.target.value); },
                  onKeyDown: function (event) {
                    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
                    if (event.nativeEvent && event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    if (!busy && draft.trim() !== "") sendUser();
                  }
                }),
                h("div", { className: "wg_rowEnd" },
                  h("span", { className: "wg_kbdHint" }, t("panel.sendHint")),
                  h("button", { type: "button", className: "wg_btn wg_btnPrimary", disabled: busy || draft.trim() === "", onClick: sendUser }, t("panel.send")))))
          : null,
        transcript.length > 0
          ? h("div", { className: "wg_section" },
              h("div", { className: "wg_sectionHead" },
                h("div", { className: "wg_sectionTitle" }, t("panel.records")),
                h("button", {
                  type: "button",
                  className: "wg_btn wg_btnPrimary",
                  title: t("panel.archiveHint"),
                  disabled: busy,
                  onClick: archiveRecords
                }, t("panel.archive"))),
              h("div", { className: "wg_lines" }, transcript.map(function (entry, index) {
                return h(MessageLine, { entry: entry, lineKey: String(entry.ts) + ":" + index });
              })))
          : null,
        h("div", { className: "wg_section" },
          h("button", {
            type: "button",
            className: "wg_sectionToggle",
            "aria-expanded": archivesOpen,
            onClick: function () { setArchivesOpen(function (value) { return !value; }); }
          },
            h("span", { className: "wg_sectionToggleMain" },
              h("span", { className: "wg_caret" }, archivesOpen ? "▾" : "▸"),
              t("panel.archived") + (archives.length > 0 ? " · " + archives.length : "")),
            h("span", { className: "wg_sectionToggleHint" }, archivesOpen ? t("panel.collapse") : t("panel.expand"))),
          archives.length === 0
            ? h("div", { className: "wg_empty" }, t("panel.archiveEmpty"))
            : archivesOpen ? h("div", { className: "wg_archGroups" }, archiveGroups.map(function (group) {
                return h("div", { className: "wg_archGroup", key: group.date || "none" },
                  h("div", { className: "wg_date" }, group.date || "—"),
                  Array.from(group.projects.entries()).map(function (entry) {
                    const projectName = entry[0];
                    const meetings = entry[1].slice().sort(function (a, b) {
                      if ((b.favorite ? 1 : 0) !== (a.favorite ? 1 : 0)) {
                        return (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0);
                      }
                      return (b.startedAt || 0) - (a.startedAt || 0);
                    });
                    return h("div", { className: "wg_archProject", key: projectName },
                      h("div", { className: "wg_archProjectName" }, projectName),
                      meetings.map(function (record) {
                        const messages = Array.isArray(record.messages) ? record.messages : [];
                        const participants = Array.isArray(record.participants) ? record.participants : [];
                        const open = openMeetings.indexOf(record.id) >= 0;
                        const time = clock(record.startedAt) + (record.endedAt ? "–" + clock(record.endedAt) : "");
                        return h("div", { className: "wg_archItem", key: record.id },
                          h("div", { className: "wg_archTop" },
                            h("button", {
                              type: "button",
                              className: "wg_archHead",
                              "aria-expanded": open,
                              onClick: function () { toggleArchive(record.id); }
                            },
                              h("span", { className: "wg_archAgenda" },
                                record.favorite ? h("span", { className: "wg_star", title: t("panel.favorite") }, "★") : null,
                                record.agenda || t("panel.noAgenda")),
                              h("span", { className: "wg_archMeta" },
                                [time, messages.length + " " + t("panel.msgCount")].filter(Boolean).join(" · "))),
                            h("div", { className: "wg_archActions" },
                              h("button", {
                                type: "button",
                                className: "wg_btn wg_btnGhost wg_btnSmall",
                                disabled: busy,
                                title: record.favorite ? t("panel.unfavorite") : t("panel.favorite"),
                                onClick: function () { setFavorite(record); }
                              }, record.favorite ? "★" : "☆"),
                              h("button", {
                                type: "button",
                                className: "wg_btn wg_btnGhost wg_btnSmall",
                                disabled: busy,
                                title: t("panel.restartHint"),
                                onClick: function () { restartArchived(record); }
                              }, t("panel.restart")),
                              h("button", {
                                type: "button",
                                className: "wg_btn wg_btnGhost wg_btnSmall wg_btnDanger",
                                disabled: busy,
                                onClick: function () { deleteArchived(record); }
                              }, t("panel.delete")))),
                          open
                            ? h("div", { className: "wg_archBody" },
                                record.summary
                                  ? h("div", { className: "wg_archField" }, t("panel.summaryLabel") + "：" + record.summary)
                                  : null,
                                participants.length > 0
                                  ? h("div", { className: "wg_archField" },
                                      t("panel.participants") + "：" +
                                      participants.map(function (item) { return item && (item.name || item.id); }).filter(Boolean).join("、"))
                                  : null,
                                messages.length === 0
                                  ? h("div", { className: "wg_empty" }, t("panel.noMessages"))
                                  : h("div", { className: "wg_archMsgs" }, messages.map(function (message, index) {
                                      return h(MessageLine, { entry: message, lineKey: String(message.ts) + ":" + index });
                                    })))
                            : null);
                      }));
                  }));
              })) : null),
        h("div", { className: "wg_hint" }, t("panel.hint")),
        starNotice
          ? h("div", { className: "wg_starToast" },
              t("panel.starPrefix"),
              h("a", {
                href: "https://github.com/Sonder-frmc/dialogue-collaboration",
                target: "_blank",
                rel: "noopener noreferrer"
              }, t("panel.star")))
          : null,
        warn ? h("div", { className: "wg_error" }, warn) : null,
        error ? h("div", { className: "wg_error" }, t("panel.error") + error) : null);
    }

    const inject = ["slots", "sidebarRightTabs", "locale", "contextMenus"];

    function apply(ctx) {
      api = {
        t: ctx.locale.bind(NS)
      };
      ctx.effect(function () {
        const dispose = ctx.locale.register(NS, { zh: zh, en: en });
        return function () {
          if (typeof dispose === "function") dispose();
        };
      }, "work-group: dictionaries");
      ctx.effect(function () {
        return installStyles();
      }, "work-group: styles");
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          priority: "builtin",
          title: function () {
            return t("tab.title");
          },
          guide: [
            {
              id: "open",
              order: 25,
              icon: WorkGroupIcon,
              title: function () {
                return t("guide.title");
              },
              description: function () {
                return t("guide.desc");
              }
            }
          ]
        });
      }, "work-group: tab type");
      function registerSlot(options, component) {
        return ctx.slots.inject(options.name, function () {
          return ctx.slots.register(options, component);
        });
      }
      registerSlot({
        name: "sidebar.right.pane.tab",
        key: TAB_ID,
        locale: NS,
        inject: function (sessionId, actions) {
          return { sessionId: sessionId, actions: actions };
        }
      }, GroupPanel);
      registerSlot({ name: "sidebar.right.pane.tab.title", key: TAB_ID, locale: NS }, TabTitle);
      registerSlot({ name: "contextMenu.icon", key: "work-group.toggle" }, WorkGroupIcon);
      ctx.effect(function () {
        return ctx.contextMenus.register({
          id: "work-group.toggle",
          target: "workspace",
          order: 200,
          resolve: async function (target, signal) {
            const workspaceId = target && target.workspaceId ? String(target.workspaceId) : "";
            if (workspaceId === "") return [];
            let enabled = false;
            try {
              const info = await rpc("workspace_state", { workspaceId: workspaceId });
              enabled = info.enabled === true;
            } catch (error) {
              return [];
            }
            if (signal && signal.aborted) return [];
            return [{
              id: "toggle",
              label: enabled ? t("menu.turnOff") : t("menu.turnOn"),
              icon: { key: "work-group.toggle" },
              failureLabel: t("menu.failure"),
              run: function () {
                return rpc("toggle", { workspaceId: workspaceId, enabled: !enabled }).then(function (result) {
                  ctx.contextMenus.notify(
                    result.enabled ? t("menu.doneOn") : t("menu.doneOff"),
                    true
                  );
                });
              }
            }];
          }
        });
      }, "work-group: workspace menu");
    }

    return {
      inject: inject,
      apply: apply
    };
  }
});
