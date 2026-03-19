chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));

  chrome.storage.local.get(["groups"], (result) => {
    if (!result.groups) {
      chrome.storage.local.set({
        groups: [
          { id: "g-001", name: "Productivity" },
          { id: "g-002", name: "Work" },
          { id: "g-003", name: "Gemini" }
        ],
        prompts: []
      }, updateContextMenus);
    } else {
        updateContextMenus();
    }
  });
});

chrome.runtime.onStartup.addListener(() => {
    updateContextMenus();
});

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.prompts) {
        updateContextMenus();
    }
});

function updateContextMenus() {
    chrome.contextMenus.removeAll(() => {
        chrome.storage.local.get(['prompts'], (result) => {
            const prompts = result.prompts || [];
            const favPrompts = prompts.filter(p => p.isFavorite);
            if (favPrompts.length > 0) {
                chrome.contextMenus.create({
                    id: "aeroprompt-parent",
                    title: "AeroPrompt",
                    contexts: ["selection"]
                });
                favPrompts.forEach(p => {
                    chrome.contextMenus.create({
                        id: `pv-${p.id}`,
                        parentId: "aeroprompt-parent",
                        title: p.nickname ? `Wrap with: ${p.nickname}` : "Untitled Prompt",
                        contexts: ["selection"]
                    });
                });
            }
        });
    });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId.startsWith("pv-")) {
        const promptId = info.menuItemId.replace("pv-", "");
        chrome.storage.local.get(['prompts'], (result) => {
            const prompts = result.prompts || [];
            const p = prompts.find(x => x.id === promptId);
            if (p && tab.id) {
                const finalStr = `${p.content}\n\n"${info.selectionText}"`;
                chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: (text) => {
                        const ta = document.createElement('textarea');
                        ta.value = text;
                        ta.style.position = 'fixed';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        ta.focus();
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                        
                        const toast = document.createElement('div');
                        toast.textContent = "Vault Prompt Wrapped & Copied!";
                        toast.style.position = 'fixed';
                        toast.style.bottom = '20px';
                        toast.style.right = '20px';
                        toast.style.background = '#10b981';
                        toast.style.color = 'white';
                        toast.style.padding = '8px 16px';
                        toast.style.borderRadius = '6px';
                        toast.style.zIndex = '999999';
                        toast.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
                        toast.style.fontFamily = 'system-ui, sans-serif';
                        toast.style.fontSize = '14px';
                        toast.style.transition = 'opacity 0.3s';
                        document.body.appendChild(toast);
                        setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => document.body.removeChild(toast), 300); }, 2000);
                    },
                    args: [finalStr]
                });
            }
        });
    }
});

// --- Omnibox Logic ---
chrome.omnibox.onInputChanged.addListener((text, suggest) => {
    chrome.storage.local.get(['prompts'], (result) => {
        const prompts = result.prompts || [];
        const lowerSearch = text.toLowerCase();
        
        let matches = prompts.filter(p => 
            (p.nickname && p.nickname.toLowerCase().includes(lowerSearch)) || 
            (p.content && p.content.toLowerCase().includes(lowerSearch))
        ).slice(0, 6);
        
        if (matches.length > 0) {
            chrome.omnibox.setDefaultSuggestion({
                description: `Copy: <match>${matches[0].nickname || 'Untitled'}</match> - <url>${matches[0].content.substring(0, 40).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}...</url>`
            });
            const suggestions = matches.slice(1).map(p => {
                let desc = p.nickname ? `${p.nickname} - ` : ``;
                let snippet = p.content.replace(/<[^>]*>?/gm, '').replace(/\\s+/g, ' ').substring(0, 50);
                desc += snippet + "...";
                desc = desc.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
                return {
                    content: p.id,
                    description: `<dim>Copy:</dim> <match>${desc}</match>`
                };
            });
            suggest(suggestions);
        }
    });
});

chrome.omnibox.onInputEntered.addListener((text) => {
    chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
        if (!tabs[0]) return;
        chrome.storage.local.get(['prompts'], (result) => {
            const prompts = result.prompts || [];
            let p = prompts.find(x => x.id === text);
            if (!p) {
                 const lowerSearch = text.toLowerCase();
                 p = prompts.find(x => (x.nickname && x.nickname.toLowerCase().includes(lowerSearch)) || (x.content && x.content.toLowerCase().includes(lowerSearch)));
            }
            if (p) {
                 chrome.scripting.executeScript({
                     target: { tabId: tabs[0].id },
                     func: (copiedText) => {
                        const ta = document.createElement('textarea');
                        ta.value = copiedText;
                        ta.style.position = 'fixed';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        ta.focus();
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                        alert("AeroPrompt: Copied to clipboard!");
                     },
                     args: [p.content]
                 });
            }
        });
    });
});
