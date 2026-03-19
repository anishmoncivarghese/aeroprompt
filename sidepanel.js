document.addEventListener('DOMContentLoaded', () => {
    // Basic elements
    const addGroupBtn = document.getElementById('add-group-btn');
    const newGroupForm = document.getElementById('new-group-form');
    const saveGroupBtn = document.getElementById('save-group-btn');
    const groupNameInput = document.getElementById('group-name-input');
    
    const promptInput = document.getElementById('prompt-input');
    const promptNicknameInput = document.getElementById('prompt-nickname-input');
    const groupSelect = document.getElementById('group-select');
    const savePromptBtn = document.getElementById('save-prompt-btn');
    const libraryContainer = document.getElementById('library-container');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    
    // Auth elements
    const authScreen = document.getElementById('auth-screen');
    const mainContent = document.getElementById('main-content');
    const settingsSection = document.querySelector('.settings-section');
    const authBtn = document.getElementById('auth-btn');
    const pinFallback = document.getElementById('pin-fallback');
    const pinInput = document.getElementById('pin-input');
    const pinSubmit = document.getElementById('pin-submit');
    const appLockToggle = document.getElementById('app-lock-toggle');
    const pinSetup = document.getElementById('pin-setup');
    const newPinInput = document.getElementById('new-pin');
    const savePinBtn = document.getElementById('save-pin-btn');
    
    // Backup elements
    const exportVaultBtn = document.getElementById('export-vault-btn');
    const importVaultBtn = document.getElementById('import-vault-btn');
    const importFileInput = document.getElementById('import-file-input');

    // Rearrange Mode elements
    const rearrangeBtn = document.getElementById('rearrange-btn');
    const rearrangeSaveBtn = document.getElementById('rearrange-save-btn');
    const rearrangeCancelBtn = document.getElementById('rearrange-cancel-btn');
    let isRearranging = false;

    let currentSettings = { isAppLockEnabled: false, pin: "", credentialId: null };

    // Initialize Security State
    chrome.storage.local.get(['settings', 'groups', 'prompts'], (result) => {
        if (result.settings) {
            currentSettings = result.settings;
            appLockToggle.checked = currentSettings.isAppLockEnabled;
        }

        if (currentSettings.isAppLockEnabled) {
            // Lock active -> hide DOM elements
            mainContent.classList.add('hidden');
            settingsSection.classList.add('hidden');
            authScreen.classList.remove('hidden');
        } else {
            // Unlocked
            initApp(result.groups || [], result.prompts || []);
        }
    });

    function initApp(groups, prompts) {
        authScreen.classList.add('hidden');
        mainContent.classList.remove('hidden');
        settingsSection.classList.remove('hidden');
        renderGroupSelect(groups);
        renderLibrary(groups, prompts);
    }

    function reloadData(searchTerm = "") {
        chrome.storage.local.get(['groups', 'prompts'], (result) => {
            renderGroupSelect(result.groups || []);
            renderLibrary(result.groups || [], result.prompts || [], searchTerm);
        });
    }

    searchInput.addEventListener('input', () => {
        const term = searchInput.value.trim();
        if (term.length > 0) {
            clearSearchBtn.classList.remove('hidden');
        } else {
            clearSearchBtn.classList.add('hidden');
        }
        reloadData(term);
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.classList.add('hidden');
        reloadData('');
        searchInput.focus();
    });

    // --- Biometric/WebAuthn Helpers ---
    function arrayBufferToBase64(buffer) {
        let binary = '';
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    }
    
    function base64ToArrayBuffer(base64) {
        const binary_string = atob(base64);
        const len = binary_string.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binary_string.charCodeAt(i);
        }
        return bytes.buffer;
    }

    // --- Authentication Flow ---
    authBtn.addEventListener('click', async () => {
        if (currentSettings.credentialId) {
            try {
                const credIdBuffer = base64ToArrayBuffer(currentSettings.credentialId);
                const publicKeyCredentialRequestOptions = {
                    challenge: Uint8Array.from("randomStringChallengeVerify", c => c.charCodeAt(0)),
                    allowCredentials: [{
                        id: credIdBuffer,
                        type: 'public-key',
                        transports: ['internal']
                    }],
                    userVerification: 'required',
                    timeout: 60000
                };
            
                await navigator.credentials.get({
                    publicKey: publicKeyCredentialRequestOptions
                });
                
                // Passed biometrics
                reloadData();
                mainContent.classList.remove('hidden');
                settingsSection.classList.remove('hidden');
                authScreen.classList.add('hidden');
            } catch (err) {
                console.warn("Biometric verification failed/cancelled", err);
                pinFallback.classList.remove('hidden');
                pinInput.focus();
            }
        } else {
            pinFallback.classList.remove('hidden');
            pinInput.focus();
        }
    });

    pinSubmit.addEventListener('click', () => {
        if (pinInput.value === currentSettings.pin) {
            pinInput.value = '';
            reloadData();
            mainContent.classList.remove('hidden');
            settingsSection.classList.remove('hidden');
            authScreen.classList.add('hidden');
        } else {
            alert("Incorrect PIN");
        }
    });

    // --- Settings / App Lock Setup ---
    appLockToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
            pinSetup.classList.remove('hidden');
        } else {
            pinSetup.classList.add('hidden');
            currentSettings.isAppLockEnabled = false;
            currentSettings.pin = "";
            currentSettings.credentialId = null;
            chrome.storage.local.set({ settings: currentSettings });
        }
    });

    savePinBtn.addEventListener('click', async () => {
        const pin = newPinInput.value.trim();
        if (!pin) return alert("Enter a valid PIN");

        currentSettings.pin = pin;
        currentSettings.isAppLockEnabled = true;

        // Try to setup WebAuthn
        try {
            const publicKeyCredentialCreationOptions = {
                challenge: Uint8Array.from("randomStringChallenge", c => c.charCodeAt(0)),
                rp: { name: "AeroPrompt" },
                user: {
                    id: Uint8Array.from("userIdentifier", c => c.charCodeAt(0)),
                    name: "user@aeroprompt",
                    displayName: "AeroPrompt User"
                },
                pubKeyCredParams: [{alg: -7, type: "public-key"}, {alg: -257, type: "public-key"}],
                authenticatorSelection: {
                    authenticatorAttachment: "platform",
                    userVerification: "required"
                },
                timeout: 60000,
                attestation: "none"
            };

            const credential = await navigator.credentials.create({
                publicKey: publicKeyCredentialCreationOptions
            });
            currentSettings.credentialId = arrayBufferToBase64(credential.rawId);
        } catch (err) {
            console.warn("Biometric setup skipped or unsupported", err);
        }

        chrome.storage.local.set({ settings: currentSettings }, () => {
            alert("App Lock Enabled. Biometrics preferred, PIN as fallback.");
            newPinInput.value = '';
            pinSetup.classList.add('hidden');
        });
    });

    // --- Data Backup Logic ---
    exportVaultBtn.addEventListener('click', () => {
        chrome.storage.local.get(['groups', 'prompts'], (result) => {
            const dataStr = JSON.stringify({
                groups: result.groups || [],
                prompts: result.prompts || []
            }, null, 2);
            const blob = new Blob([dataStr], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `AeroPrompt_Backup_${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
        });
    });

    importVaultBtn.addEventListener('click', () => {
        importFileInput.click();
    });

    importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (!Array.isArray(data.groups) || !Array.isArray(data.prompts)) throw new Error("Invalid format");
                
                const confirmImport = window.confirm(`Found ${data.groups.length} groups and ${data.prompts.length} prompts in backup.\n\nDo you want to overwrite your current library (OK) or cancel? WARNING: This removes all existing prompts.`);
                if (confirmImport) {
                    chrome.storage.local.set({ groups: data.groups, prompts: data.prompts }, () => {
                        window.alert('Vault imported successfully!');
                        reloadData();
                    });
                }
            } catch (err) {
                window.alert("Failed to parse the backup file. Ensure it is a valid AeroPrompt JSON.");
                console.error("Import error:", err);
            }
            importFileInput.value = '';
        };
        reader.readAsText(file);
    });

    // --- Rearrange Mode Logic ---
    rearrangeBtn.addEventListener('click', () => {
        isRearranging = true;
        rearrangeBtn.classList.add('hidden');
        rearrangeSaveBtn.classList.remove('hidden');
        rearrangeCancelBtn.classList.remove('hidden');
        
        document.querySelectorAll('.accordion').forEach(acc => {
            acc.classList.remove('active');
            const rightSide = acc.lastElementChild;
            if (rightSide && rightSide.children.length > 0) {
                 for(let i=0; i<rightSide.children.length; i++){
                     if(rightSide.children[i].tagName !== 'SPAN') { rightSide.children[i].style.display = 'none'; }
                 }
            }
            if(acc.dataset.groupId !== 'favorites') {
                acc.draggable = true;
                acc.classList.add('rearrange-mode');
            }
        });
        document.querySelectorAll('.panel').forEach(panel => { panel.style.maxHeight = null; });
        document.querySelectorAll('.prompt-item').forEach(item => { item.draggable = false; });
    });

    rearrangeCancelBtn.addEventListener('click', () => {
        isRearranging = false;
        rearrangeBtn.classList.remove('hidden');
        rearrangeSaveBtn.classList.add('hidden');
        rearrangeCancelBtn.classList.add('hidden');
        reloadData();
    });

    rearrangeSaveBtn.addEventListener('click', () => {
        const accs = document.querySelectorAll('.accordion');
        chrome.storage.local.get(['groups'], (result) => {
            let currentGroups = result.groups || [];
            let newOrder = [];
            accs.forEach(acc => {
                const gid = acc.dataset.groupId;
                if (gid && gid !== 'favorites') {
                    const g = currentGroups.find(x => x.id === gid);
                    if (g) newOrder.push(g);
                }
            });
            currentGroups.forEach(g => { if(!newOrder.find(x => x.id === g.id)) newOrder.push(g); });
            chrome.storage.local.set({ groups: newOrder }, () => {
                isRearranging = false;
                rearrangeBtn.classList.remove('hidden');
                rearrangeSaveBtn.classList.add('hidden');
                rearrangeCancelBtn.classList.add('hidden');
                reloadData();
            });
        });
    });

    // --- Phase 2 Core UI Logic ---
    function renderGroupSelect(groups) {
        groupSelect.innerHTML = '';
        groups.forEach(group => {
            const option = document.createElement('option');
            option.value = group.id;
            option.textContent = group.name;
            groupSelect.appendChild(option);
        });
    }

    function renderPromptsIntoPanel(promptList, panelEl, accBtnEl, groupId) {
        promptList.forEach(p => {
            const promptItem = document.createElement('div');
            promptItem.className = 'prompt-item';
            
            if (groupId !== 'favorites') {
                promptItem.draggable = true;
                promptItem.dataset.promptId = p.id;
                promptItem.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', p.id); promptItem.classList.add('dragging'); });
                promptItem.addEventListener('dragend', () => { promptItem.classList.remove('dragging'); document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over')); });
                promptItem.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
                promptItem.addEventListener('dragenter', (e) => { e.preventDefault(); promptItem.classList.add('drag-over'); });
                promptItem.addEventListener('dragleave', (e) => { 
                    if (!promptItem.contains(e.relatedTarget)) {
                        promptItem.classList.remove('drag-over'); 
                    }
                });
                promptItem.addEventListener('drop', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    promptItem.classList.remove('drag-over');
                    const draggedId = e.dataTransfer.getData('text/plain');
                    if (draggedId === p.id) return;
                    chrome.storage.local.get(['prompts'], (result) => {
                        let arr = result.prompts || [];
                        const dI = arr.findIndex(x => x.id === draggedId);
                        let tI = arr.findIndex(x => x.id === p.id);
                        if (dI !== -1 && tI !== -1) {
                            const [item] = arr.splice(dI, 1);
                            item.groupId = p.groupId;
                            if (dI < tI) tI--; // Adjust for array shift
                            arr.splice(tI, 0, item);
                            chrome.storage.local.set({ prompts: arr }, () => reloadData());
                        }
                    });
                });
            }
            
            const nickContentContainer = document.createElement('div');
            const nickEl = document.createElement('strong');
            nickEl.style.display = 'block';
            nickEl.style.marginBottom = '2px';
            nickEl.textContent = p.nickname || 'Untitled Prompt';
            nickContentContainer.appendChild(nickEl);
            
            const contentEl = document.createElement('div');
            contentEl.className = 'markdown-body';
            if (typeof marked !== 'undefined') {
                contentEl.innerHTML = marked.parse(p.content);
            } else {
                contentEl.textContent = p.content;
            }
            nickContentContainer.appendChild(contentEl);

            const editNickInput = document.createElement('input');
            editNickInput.type = 'text';
            editNickInput.value = p.nickname || '';
            editNickInput.className = 'edit-nick-input';
            editNickInput.style.display = 'none';

            const editContentInput = document.createElement('textarea');
            editContentInput.value = p.content;
            editContentInput.className = 'edit-content-input';
            editContentInput.style.display = 'none';

            promptItem.appendChild(nickContentContainer);
            promptItem.appendChild(editNickInput);
            promptItem.appendChild(editContentInput);

            const footerEl = document.createElement('div');
            footerEl.style.display = 'flex';
            footerEl.style.justifyContent = 'space-between';
            footerEl.style.alignItems = 'flex-end';
            footerEl.style.marginTop = '8px';
            
            const dateEl = document.createElement('small');
            dateEl.style.color = '#9ca3af';
            dateEl.style.fontSize = '11px';
            
            let displayDate = new Date(p.createdAt);
            let datePrefix = "Date added: ";
            if (p.modifiedAt) {
                displayDate = new Date(p.modifiedAt);
                datePrefix = "Last modified: ";
            }
            dateEl.textContent = `${datePrefix}${displayDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`;
            footerEl.appendChild(dateEl);

            // --- Action Icons ---
            const starBtn = document.createElement('button');
            starBtn.className = 'edit-btn';
            starBtn.title = p.isFavorite ? 'Remove from Favorites' : 'Add to Favorites';
            starBtn.innerHTML = p.isFavorite 
                ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="#f59e0b" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`
                : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
            
            starBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                chrome.storage.local.get(['prompts'], (result) => {
                    let updatedPrompts = result.prompts || [];
                    const index = updatedPrompts.findIndex(existing => existing.id === p.id);
                    if (index !== -1) {
                        updatedPrompts[index].isFavorite = !updatedPrompts[index].isFavorite;
                        chrome.storage.local.set({ prompts: updatedPrompts }, () => reloadData());
                    }
                });
            });

            const editBtn = document.createElement('button');
            editBtn.className = 'edit-btn';
            editBtn.title = 'Edit prompt';
            editBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`;

            const saveBtn = document.createElement('button');
            saveBtn.className = 'edit-btn';
            saveBtn.style.color = 'var(--secondary-color)';
            saveBtn.style.borderColor = 'var(--secondary-color)';
            saveBtn.style.display = 'none';
            saveBtn.title = 'Save changes';
            saveBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'edit-btn';
            cancelBtn.style.color = '#ef4444';
            cancelBtn.style.borderColor = '#ef4444';
            cancelBtn.style.display = 'none';
            cancelBtn.title = 'Cancel editing';
            cancelBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

            editBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                nickContentContainer.style.display = 'none';
                editNickInput.style.display = 'block';
                editContentInput.style.display = 'block';
                editBtn.style.display = 'none';
                copyBtn.style.display = 'none';
                deleteBtn.style.display = 'none';
                starBtn.style.display = 'none';
                saveBtn.style.display = 'flex';
                cancelBtn.style.display = 'flex';
                editNickInput.focus();
            });

            cancelBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                nickContentContainer.style.display = 'block';
                editNickInput.style.display = 'none';
                editContentInput.style.display = 'none';
                editNickInput.value = p.nickname || '';
                editContentInput.value = p.content;
                editBtn.style.display = 'flex';
                copyBtn.style.display = 'flex';
                deleteBtn.style.display = 'flex';
                starBtn.style.display = 'flex';
                saveBtn.style.display = 'none';
                cancelBtn.style.display = 'none';
            });

            saveBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const newNick = editNickInput.value.trim();
                const newContent = editContentInput.value.trim();
                if (!newContent) { alert("Prompt content cannot be empty."); return; }
                chrome.storage.local.get(['prompts'], (result) => {
                    let updatedPrompts = result.prompts || [];
                    const index = updatedPrompts.findIndex(existing => existing.id === p.id);
                    if (index !== -1) {
                        updatedPrompts[index].nickname = newNick || "Untitled";
                        updatedPrompts[index].content = newContent;
                        updatedPrompts[index].modifiedAt = new Date().toISOString();
                        chrome.storage.local.set({ prompts: updatedPrompts }, () => reloadData());
                    }
                });
            });

            const copyBtn = document.createElement('button');
            copyBtn.className = 'copy-btn';
            copyBtn.title = 'Copy to clipboard';
            copyBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
            copyBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                handlePromptAction(p, promptItem, 'copy', copyBtn);
            });

            const sendBtn = document.createElement('button');
            sendBtn.className = 'copy-btn';
            sendBtn.style.color = '#8b5cf6';
            sendBtn.style.borderColor = '#8b5cf6';
            sendBtn.title = 'Magic Inject to ChatGPT/Claude/Gemini';
            sendBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>`;
            sendBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                handlePromptAction(p, promptItem, 'send', sendBtn);
            });

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-btn';
            deleteBtn.title = 'Delete prompt';
            deleteBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2-2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.confirm("Do you want to delete this prompt?")) {
                    chrome.storage.local.get(['prompts'], (result) => {
                        let updatedPrompts = result.prompts || [];
                        updatedPrompts = updatedPrompts.filter(existing => existing.id !== p.id);
                        chrome.storage.local.set({ prompts: updatedPrompts }, () => reloadData());
                    });
                }
            });

            const actionContainer = document.createElement('div');
            actionContainer.style.display = 'flex';
            actionContainer.style.gap = '8px';

            actionContainer.appendChild(starBtn);
            actionContainer.appendChild(editBtn);
            actionContainer.appendChild(copyBtn);
            actionContainer.appendChild(sendBtn);
            actionContainer.appendChild(deleteBtn);
            actionContainer.appendChild(saveBtn);
            actionContainer.appendChild(cancelBtn);

            footerEl.appendChild(actionContainer);
            promptItem.appendChild(footerEl);
            panelEl.appendChild(promptItem);
        });

        if (groupId !== 'favorites') {
            panelEl.addEventListener('dragenter', (e) => e.preventDefault());
            panelEl.addEventListener('dragover', (e) => e.preventDefault());
            panelEl.addEventListener('drop', (e) => {
                e.preventDefault();
                if (e.target !== panelEl && !e.target.classList.contains('empty-msg')) return;
                const draggedId = e.dataTransfer.getData('text/plain');
                chrome.storage.local.get(['prompts'], (result) => {
                    let arr = result.prompts || [];
                    const dI = arr.findIndex(x => x.id === draggedId);
                    if (dI !== -1 && arr[dI].groupId !== groupId) {
                        const [item] = arr.splice(dI, 1);
                        item.groupId = groupId;
                        arr.push(item);
                        chrome.storage.local.set({ prompts: arr }, () => reloadData());
                    }
                });
            });
        }

        if (promptList.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'empty-msg prompt-item';
            emptyMsg.textContent = 'No prompts in this group yet. Drop prompts here!';
            emptyMsg.style.color = '#9ca3af';
            emptyMsg.style.fontStyle = 'italic';
            panelEl.appendChild(emptyMsg);
        }

        accBtnEl.addEventListener('click', function(e) {
            if (isRearranging && typeof isRearranging !== 'undefined') {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            this.classList.toggle('active');
            if (panelEl.style.maxHeight) {
                panelEl.style.maxHeight = null;
            } else {
                panelEl.style.maxHeight = panelEl.scrollHeight + "px";
            }
        });
    }

    function renderLibrary(groups, prompts, searchTerm = "") {
        libraryContainer.innerHTML = '';
        if (groups.length === 0) {
            libraryContainer.innerHTML = '<p style="color:#9ca3af; font-size:13px;">No groups found.</p>';
            return;
        }
        
        let foundAny = false;

        // --- Render Favorites ---
        let favPrompts = prompts.filter(p => p.isFavorite);
        if (searchTerm) {
            const lowerTerm = searchTerm.toLowerCase();
            favPrompts = favPrompts.filter(p => (p.nickname || "Untitled").toLowerCase().includes(lowerTerm));
        }
        if (favPrompts.length > 0) {
            foundAny = true;
            const favAccBtn = document.createElement('button');
            favAccBtn.className = 'accordion';
            favAccBtn.dataset.groupId = 'favorites';
            
            const favLeftSide = document.createElement('div');
            favLeftSide.style.display = 'flex';
            favLeftSide.style.alignItems = 'center';
            favLeftSide.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#f59e0b" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg> <span style="font-weight:bold; color:#f59e0b;">Favorites</span>`;
            
            const favRightSide = document.createElement('div');
            const favCountSpan = document.createElement('span');
            favCountSpan.style.color = '#f59e0b';
            favCountSpan.style.fontSize = '12px';
            favCountSpan.textContent = `(${favPrompts.length})`;
            favRightSide.appendChild(favCountSpan);

            favAccBtn.appendChild(favLeftSide);
            favAccBtn.appendChild(favRightSide);
            
            const favPanel = document.createElement('div');
            favPanel.className = 'panel';

            renderPromptsIntoPanel(favPrompts, favPanel, favAccBtn, 'favorites');
            libraryContainer.appendChild(favAccBtn);
            libraryContainer.appendChild(favPanel);

            if (searchTerm) {
                favAccBtn.classList.add('active');
                setTimeout(() => { if (favPanel.scrollHeight) favPanel.style.maxHeight = favPanel.scrollHeight + "px"; }, 10);
            }
        }

        // --- Render Standard Groups ---
        groups.forEach(group => {
            let groupPrompts = prompts.filter(p => p.groupId === group.id);
            if (searchTerm) {
                const lowerTerm = searchTerm.toLowerCase();
                groupPrompts = groupPrompts.filter(p => (p.nickname || "Untitled").toLowerCase().includes(lowerTerm));
            }
            if (searchTerm && groupPrompts.length === 0) return;
            foundAny = true;

            const accBtn = document.createElement('button');
            accBtn.className = 'accordion';
            accBtn.dataset.groupId = group.id;

            accBtn.addEventListener('dragstart', (e) => {
                if(!isRearranging) { e.preventDefault(); return; }
                e.dataTransfer.setData('text/plain', group.id);
                accBtn.classList.add('dragging-group');
                e.stopPropagation();
            });
            accBtn.addEventListener('dragend', () => {
                if(!isRearranging) return;
                accBtn.classList.remove('dragging-group');
                document.querySelectorAll('.drag-over-group').forEach(el => el.classList.remove('drag-over-group'));
            });
            accBtn.addEventListener('dragover', (e) => {
                if(!isRearranging) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
            });
            accBtn.addEventListener('dragenter', (e) => {
                if(!isRearranging) return;
                accBtn.classList.add('drag-over-group');
            });
            accBtn.addEventListener('dragleave', (e) => {
                if(!isRearranging) return;
                if (!accBtn.contains(e.relatedTarget)) {
                    accBtn.classList.remove('drag-over-group');
                }
            });
            accBtn.addEventListener('drop', (e) => {
                if(!isRearranging) return;
                e.preventDefault(); e.stopPropagation();
                accBtn.classList.remove('drag-over-group');
                const draggedId = e.dataTransfer.getData('text/plain');
                if (draggedId === group.id) return;
                
                const allNodes = Array.from(libraryContainer.children);
                let draggedAcc = null;
                let draggedPanel = null;
                for(let i=0; i<allNodes.length; i++) {
                    if (allNodes[i].dataset && allNodes[i].dataset.groupId === draggedId) {
                        draggedAcc = allNodes[i];
                        draggedPanel = allNodes[i+1];
                        break;
                    }
                }
                if (draggedAcc && draggedPanel) {
                    libraryContainer.insertBefore(draggedAcc, accBtn);
                    libraryContainer.insertBefore(draggedPanel, accBtn);
                }
            });
            
            const leftSide = document.createElement('div');
            leftSide.style.display = 'flex';
            leftSide.style.alignItems = 'center';
            leftSide.style.flexGrow = '1';
            
            const groupNameSpan = document.createElement('span');
            groupNameSpan.textContent = group.name;

            const groupNameInput = document.createElement('input');
            groupNameInput.type = 'text';
            groupNameInput.value = group.name;
            groupNameInput.style.display = 'none';
            groupNameInput.style.flexGrow = '1';
            groupNameInput.style.marginRight = '8px';
            groupNameInput.style.padding = '2px 4px';
            groupNameInput.style.border = '1px solid var(--primary-color)';
            groupNameInput.style.borderRadius = '4px';
            groupNameInput.addEventListener('click', (e) => e.stopPropagation());

            leftSide.appendChild(groupNameSpan);
            leftSide.appendChild(groupNameInput);

            const rightSide = document.createElement('div');
            rightSide.style.display = 'flex';
            rightSide.style.alignItems = 'center';
            rightSide.style.gap = '4px';

            const countSpan = document.createElement('span');
            countSpan.style.color = '#6b7280';
            countSpan.style.fontSize = '12px';
            countSpan.style.fontWeight = 'normal';
            countSpan.textContent = `(${groupPrompts.length})`;
            
            function createIconBtn(svgInner, color, title) {
                const btn = document.createElement('div');
                btn.style.color = color;
                btn.style.display = 'flex';
                btn.style.alignItems = 'center';
                btn.style.padding = '4px';
                btn.style.borderRadius = '4px';
                btn.style.cursor = 'pointer';
                btn.title = title;
                btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svgInner}</svg>`;
                return btn;
            }

            const groupEditBtn = createIconBtn('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>', '#f59e0b', 'Edit group');
            const groupSaveBtn = createIconBtn('<polyline points="20 6 9 17 4 12"></polyline>', 'var(--secondary-color)', 'Save group');
            const groupCancelBtn = createIconBtn('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>', '#ef4444', 'Cancel');
            const groupDeleteBtn = createIconBtn('<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2-2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>', '#ef4444', 'Delete group');
            
            groupSaveBtn.style.display = 'none';
            groupCancelBtn.style.display = 'none';

            groupEditBtn.addEventListener('mouseenter', () => groupEditBtn.style.backgroundColor = '#fef3c7');
            groupEditBtn.addEventListener('mouseleave', () => groupEditBtn.style.backgroundColor = 'transparent');
            groupDeleteBtn.addEventListener('mouseenter', () => groupDeleteBtn.style.backgroundColor = '#fee2e2');
            groupDeleteBtn.addEventListener('mouseleave', () => groupDeleteBtn.style.backgroundColor = 'transparent');
            groupSaveBtn.addEventListener('mouseenter', () => groupSaveBtn.style.backgroundColor = '#d1fae5');
            groupSaveBtn.addEventListener('mouseleave', () => groupSaveBtn.style.backgroundColor = 'transparent');
            groupCancelBtn.addEventListener('mouseenter', () => groupCancelBtn.style.backgroundColor = '#fee2e2');
            groupCancelBtn.addEventListener('mouseleave', () => groupCancelBtn.style.backgroundColor = 'transparent');

            groupEditBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                groupNameSpan.style.display = 'none';
                groupNameInput.style.display = 'block';
                countSpan.style.display = 'none';
                groupEditBtn.style.display = 'none';
                groupDeleteBtn.style.display = 'none';
                groupSaveBtn.style.display = 'flex';
                groupCancelBtn.style.display = 'flex';
                groupNameInput.focus();
            });

            groupCancelBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                groupNameSpan.style.display = 'block';
                groupNameInput.style.display = 'none';
                groupNameInput.value = group.name;
                countSpan.style.display = 'inline';
                groupEditBtn.style.display = 'flex';
                groupDeleteBtn.style.display = 'flex';
                groupSaveBtn.style.display = 'none';
                groupCancelBtn.style.display = 'none';
            });

            groupSaveBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const newName = groupNameInput.value.trim();
                if (!newName) { alert("Group name cannot be empty."); return; }
                chrome.storage.local.get(['groups'], (result) => {
                    let updatedGroups = result.groups || [];
                    const index = updatedGroups.findIndex(g => g.id === group.id);
                    if (index !== -1) {
                        updatedGroups[index].name = newName;
                        chrome.storage.local.set({ groups: updatedGroups }, () => reloadData());
                    }
                });
            });
            
            groupDeleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.confirm(`Do you want to delete the group "${group.name}"?\n\n${groupPrompts.length} prompt(s) under this group will also be permanently deleted.`)) {
                    chrome.storage.local.get(['groups', 'prompts'], (result) => {
                        let updatedGroups = result.groups || [];
                        let updatedPrompts = result.prompts || [];
                        updatedGroups = updatedGroups.filter(g => g.id !== group.id);
                        updatedPrompts = updatedPrompts.filter(p => !p.groupId || p.groupId !== group.id);
                        chrome.storage.local.set({ groups: updatedGroups, prompts: updatedPrompts }, () => reloadData());
                    });
                }
            });

            rightSide.appendChild(groupEditBtn);
            rightSide.appendChild(groupDeleteBtn);
            rightSide.appendChild(countSpan);
            rightSide.appendChild(groupSaveBtn);
            rightSide.appendChild(groupCancelBtn);

            accBtn.appendChild(leftSide);
            accBtn.appendChild(rightSide);
            
            const panel = document.createElement('div');
            panel.className = 'panel';

            renderPromptsIntoPanel(groupPrompts, panel, accBtn, group.id);

            libraryContainer.appendChild(accBtn);
            libraryContainer.appendChild(panel);
            
            if (searchTerm) {
                accBtn.classList.add('active');
                setTimeout(() => { if (panel.scrollHeight) panel.style.maxHeight = panel.scrollHeight + "px"; }, 10);
            }
        });
        
        if (searchTerm && !foundAny) {
            libraryContainer.innerHTML = '<p style="color:#9ca3af; font-size:13px; margin-top: 12px;">No matching prompts found.</p>';
        }
    }

    addGroupBtn.addEventListener('click', () => {
        newGroupForm.classList.toggle('hidden');
        if (!newGroupForm.classList.contains('hidden')) groupNameInput.focus();
    });

    saveGroupBtn.addEventListener('click', () => {
        const name = groupNameInput.value.trim();
        if (!name) return;

        chrome.storage.local.get(['groups'], (result) => {
            const groups = result.groups || [];
            groups.push({ id: 'g-' + Date.now(), name: name });
            chrome.storage.local.set({ groups }, () => {
                newGroupForm.classList.add('hidden');
                groupNameInput.value = '';
                reloadData();
            });
        });
    });

    savePromptBtn.addEventListener('click', () => {
        const content = promptInput.value.trim();
        const nickname = promptNicknameInput.value.trim();
        const groupId = groupSelect.value;
        if (!content || !groupId) return;

        chrome.storage.local.get(['prompts'], (result) => {
            const prompts = result.prompts || [];
            prompts.push({
                id: 'p-' + Date.now(),
                groupId: groupId,
                nickname: nickname || "Untitled",
                content: content,
                createdAt: new Date().toISOString()
            });
            chrome.storage.local.set({ prompts }, () => {
                promptInput.value = '';
                promptNicknameInput.value = '';
                reloadData();
            });
        });
    });
});

// --- Phase 7: Magic Inject & Templating ---
function handlePromptAction(p, promptWrapperElement, actionType, btnElement) {
    const pattern = /\{\{([^}]+)\}\}/g;
    let matches = [];
    let match;
    while ((match = pattern.exec(p.content)) !== null) {
        if (!matches.includes(match[1])) matches.push(match[1]);
    }
    
    if (matches.length === 0) {
        executePromptAction(p.content, actionType, btnElement);
        return;
    }
    
    const existingForm = promptWrapperElement.querySelector('.variable-form');
    if (existingForm) { existingForm.remove(); return; } // Toggle off if clicked again
    
    const formEl = document.createElement('div');
    formEl.className = 'variable-form';
    
    const title = document.createElement('h5');
    title.textContent = "Fill in Variables";
    formEl.appendChild(title);
    
    const inputs = {};
    matches.forEach(v => {
        const row = document.createElement('div');
        row.className = 'variable-row';
        const lbl = document.createElement('label');
        lbl.textContent = v;
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = `Enter ${v}...`;
        inputs[v] = inp;
        row.appendChild(lbl);
        row.appendChild(inp);
        formEl.appendChild(row);
    });
    
    const actionRow = document.createElement('div');
    actionRow.className = 'variable-actions';
    
    const compileBtn = document.createElement('button');
    compileBtn.className = 'primary-btn';
    compileBtn.style.flexGrow = '1';
    compileBtn.style.fontSize = '12px';
    compileBtn.style.padding = '6px';
    compileBtn.textContent = actionType === 'copy' ? 'Compile & Copy' : 'Compile & Send';
    if(actionType === 'send') compileBtn.style.backgroundColor = '#8b5cf6';
    
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'secondary-btn';
    cancelBtn.style.fontSize = '12px';
    cancelBtn.style.padding = '6px';
    cancelBtn.style.backgroundColor = '#ef4444';
    cancelBtn.textContent = 'Cancel';
    
    compileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        let finalStr = p.content;
        matches.forEach(v => {
            const val = inputs[v].value || `{{${v}}}`;
            finalStr = finalStr.split(`{{${v}}}`).join(val);
        });
        executePromptAction(finalStr, actionType, btnElement);
        formEl.remove();
    });
    
    cancelBtn.addEventListener('click', (e) => { e.stopPropagation(); formEl.remove(); });
    
    actionRow.appendChild(compileBtn);
    actionRow.appendChild(cancelBtn);
    formEl.appendChild(actionRow);
    
    formEl.addEventListener('click', e => e.stopPropagation());
    promptWrapperElement.appendChild(formEl);
    
    if(matches.length > 0) inputs[matches[0]].focus();
}

function executePromptAction(finalStr, actionType, btnElement) {
    const checkmarkSVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin: 0 auto; display: block;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    const crossSVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin: 0 auto; display: block;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
    const loaderSVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin: 0 auto; display: block; animation: spin 1s linear infinite;"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>`;
    
    const origWidth = btnElement.getBoundingClientRect().width;
    btnElement.style.width = origWidth + 'px';

    if (actionType === 'copy') {
        navigator.clipboard.writeText(finalStr).then(() => {
            const originalHTML = btnElement.innerHTML;
            btnElement.innerHTML = checkmarkSVG;
            btnElement.style.color = 'var(--secondary-color)';
            btnElement.style.borderColor = 'var(--secondary-color)';
            setTimeout(() => { 
                btnElement.innerHTML = originalHTML; 
                btnElement.style.color = ''; 
                btnElement.style.borderColor = ''; 
                btnElement.style.width = ''; 
            }, 1500);
        });
    } else if (actionType === 'send') {
        const originalHTML = btnElement.innerHTML;
        btnElement.innerHTML = loaderSVG;
        injectIntoAITab(finalStr).then(success => {
            if(success) {
                btnElement.innerHTML = checkmarkSVG;
                btnElement.style.color = '#10b981';
                btnElement.style.borderColor = '#10b981';
            } else {
                btnElement.innerHTML = crossSVG;
                btnElement.style.color = '#ef4444';
                btnElement.style.borderColor = '#ef4444';
            }
            setTimeout(() => { 
                btnElement.innerHTML = originalHTML; 
                btnElement.style.color = '#8b5cf6'; 
                btnElement.style.borderColor = '#8b5cf6'; 
                btnElement.style.width = ''; 
            }, 1500);
        });
    }
}

function injectIntoAITab(compiledText) {
    return new Promise((resolve) => {
        chrome.tabs.query({ url: ["*://chatgpt.com/*", "*://claude.ai/*", "*://gemini.google.com/*"] }, (tabs) => {
            if (tabs.length === 0) {
                alert("No supported AI tabs open! Please open ChatGPT, Claude, or Gemini.");
                resolve(false);
                return;
            }
            let targetTab = tabs[0];
            
            chrome.scripting.executeScript({
                target: { tabId: targetTab.id },
                func: (text) => {
                    const url = window.location.hostname;
                    let inputElement = null;
                    if (url.includes('chatgpt.com')) {
                        inputElement = document.querySelector('textarea#prompt-textarea');
                    } else if (url.includes('claude.ai')) {
                        inputElement = document.querySelector('div.ProseMirror[contenteditable="true"]');
                    } else if (url.includes('gemini.google.com')) {
                        // Gemini uses Quill or a custom rich-textarea
                        inputElement = document.querySelector('div.ql-editor[contenteditable="true"]') || 
                                       document.querySelector('div[contenteditable="true"][role="textbox"]') ||
                                       document.querySelector('rich-textarea div[contenteditable="true"]');
                    }
                    
                    if (inputElement) {
                        inputElement.focus();
                        
                        if (inputElement.tagName === 'TEXTAREA') {
                            inputElement.value = text;
                            inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                        } else if (inputElement.isContentEditable) {
                            // Gemini enforces Trusted Types (blocks innerHTML)
                            // We use execCommand for more natural injection and security compliance
                            try {
                                if (url.includes('gemini.google.com') || url.includes('claude.ai')) {
                                    // Select all to overwrite safely without hitting Trusted Types on innerHTML
                                    document.execCommand('selectAll', false, null);
                                    document.execCommand('insertText', false, text);
                                } else {
                                    document.execCommand('insertText', false, text);
                                }
                            } catch (e) {
                                // Last resort fallback for non-TrustedTypes environments
                                if (!url.includes('gemini.google.com')) {
                                    inputElement.innerText = text;
                                }
                            }
                            inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                        inputElement.focus();
                        return true;
                    } else {
                        alert('AeroPrompt: Could not find the AI input box on this page.');
                        return false;
                    }
                },
                args: [compiledText]
            }, (results) => {
                if(results && results[0] && results[0].result) {
                    chrome.tabs.update(targetTab.id, { active: true });
                    chrome.windows.update(targetTab.windowId, { focused: true });
                    resolve(true);
                } else {
                    resolve(false);
                }
            });
        });
    });
}
