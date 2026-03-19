const fs = require('fs');
let code = fs.readFileSync('sidepanel.js', 'utf8');

const startPattern = '    function renderLibrary(groups, prompts, searchTerm = "") {';
const endPattern = '    addGroupBtn.addEventListener(\'click\', () => {';

const startIndex = code.indexOf(startPattern);
const endIndex = code.indexOf(endPattern);

if (startIndex === -1 || endIndex === -1) {
    console.error("Patterns not found");
    process.exit(1);
}

const newCode = `    function renderPromptsIntoPanel(promptList, panelEl, accBtnEl, groupId) {
        promptList.forEach(p => {
            const promptItem = document.createElement('div');
            promptItem.className = 'prompt-item';
            
            const nickContentContainer = document.createElement('div');
            const nickEl = document.createElement('strong');
            nickEl.style.display = 'block';
            nickEl.style.marginBottom = '2px';
            nickEl.textContent = p.nickname || 'Untitled Prompt';
            nickContentContainer.appendChild(nickEl);
            
            const contentEl = document.createElement('span');
            contentEl.textContent = p.content;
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
            dateEl.textContent = \`\${datePrefix}\${displayDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}\`;
            footerEl.appendChild(dateEl);

            // --- Action Icons ---
            const starBtn = document.createElement('button');
            starBtn.className = 'edit-btn';
            starBtn.title = p.isFavorite ? 'Remove from Favorites' : 'Add to Favorites';
            starBtn.innerHTML = p.isFavorite 
                ? \`<svg width="14" height="14" viewBox="0 0 24 24" fill="#f59e0b" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>\`
                : \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>\`;
            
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
            editBtn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>\`;

            const saveBtn = document.createElement('button');
            saveBtn.className = 'edit-btn';
            saveBtn.style.color = 'var(--secondary-color)';
            saveBtn.style.borderColor = 'var(--secondary-color)';
            saveBtn.style.display = 'none';
            saveBtn.title = 'Save changes';
            saveBtn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>\`;

            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'edit-btn';
            cancelBtn.style.color = '#ef4444';
            cancelBtn.style.borderColor = '#ef4444';
            cancelBtn.style.display = 'none';
            cancelBtn.title = 'Cancel editing';
            cancelBtn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>\`;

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
            copyBtn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>\`;
            copyBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(p.content).then(() => {
                    const orig = copyBtn.innerHTML;
                    copyBtn.innerHTML = 'Copied!';
                    copyBtn.style.color = 'var(--secondary-color)';
                    copyBtn.style.borderColor = 'var(--secondary-color)';
                    setTimeout(() => { copyBtn.innerHTML = orig; copyBtn.style.color = ''; copyBtn.style.borderColor = ''; }, 2000);
                });
            });

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-btn';
            deleteBtn.title = 'Delete prompt';
            deleteBtn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2-2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>\`;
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
            actionContainer.appendChild(deleteBtn);
            actionContainer.appendChild(saveBtn);
            actionContainer.appendChild(cancelBtn);

            footerEl.appendChild(actionContainer);
            promptItem.appendChild(footerEl);
            panelEl.appendChild(promptItem);
        });

        if (promptList.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'prompt-item';
            emptyMsg.textContent = 'No prompts in this group yet.';
            emptyMsg.style.color = '#9ca3af';
            emptyMsg.style.fontStyle = 'italic';
            panelEl.appendChild(emptyMsg);
        }

        accBtnEl.addEventListener('click', function() {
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
            
            const favLeftSide = document.createElement('div');
            favLeftSide.style.display = 'flex';
            favLeftSide.style.alignItems = 'center';
            favLeftSide.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="#f59e0b" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg> <span style="font-weight:bold; color:#f59e0b;">Favorites</span>\`;
            
            const favRightSide = document.createElement('div');
            const favCountSpan = document.createElement('span');
            favCountSpan.style.color = '#f59e0b';
            favCountSpan.style.fontSize = '12px';
            favCountSpan.textContent = \`(\${favPrompts.length})\`;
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
            countSpan.textContent = \`(\${groupPrompts.length})\`;
            
            function createIconBtn(svgInner, color, title) {
                const btn = document.createElement('div');
                btn.style.color = color;
                btn.style.display = 'flex';
                btn.style.alignItems = 'center';
                btn.style.padding = '4px';
                btn.style.borderRadius = '4px';
                btn.style.cursor = 'pointer';
                btn.title = title;
                btn.innerHTML = \`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\${svgInner}</svg>\`;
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
                if (window.confirm(\`Do you want to delete the group "\${group.name}"?\\n\\n\${groupPrompts.length} prompt(s) under this group will also be permanently deleted.\`)) {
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
`

fs.writeFileSync('sidepanel.js', code.substring(0, startIndex) + newCode + '\n' + code.substring(endIndex));
