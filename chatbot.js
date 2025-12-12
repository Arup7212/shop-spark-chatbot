document.addEventListener('DOMContentLoaded', function() {
            const b = document.getElementById('shop-spark-chatbot-button');
            const p = document.getElementById('shop-spark-chatbot-panel');
            const c = document.getElementById('shop-spark-chatbot-close');
            const m = document.getElementById('shop-spark-chatbot-messages');
            const i = document.getElementById('shop-spark-chatbot-input');
            const s = document.getElementById('shop-spark-chatbot-send');

            let sid = localStorage.getItem('chatbot-session') || `s_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            localStorage.setItem('chatbot-session', sid);

            let ctx = { q: '', cat: '', kw: [], tot: 0, pg: 0 };

            if (!b || !p || !c || !m || !i || !s) return;

            // Chat history persistence functions
            function saveChatHistory() {
                const messages = [];
                const messageElements = m.querySelectorAll('.shop-spark-chatbot-message');

                messageElements.forEach(el => {
                    const sender = el.classList.contains('user') ? 'user' : 'bot';
                    const bubble = el.querySelector('.message-bubble');
                    const suggestions = el.querySelector('.shop-spark-chatbot-suggestions');
                    const products = el.querySelector('.shop-spark-chatbot-products');
                    const showMore = el.querySelector('.shop-spark-chatbot-show-more-btn');

                    if (bubble) {
                        messages.push({
                            type: 'message',
                            sender: sender,
                            content: bubble.textContent
                        });
                    } else if (suggestions) {
                        const suggestionButtons = suggestions.querySelectorAll('.shop-spark-chatbot-suggestion');
                        const suggestionTexts = Array.from(suggestionButtons).map(btn => btn.textContent);
                        messages.push({
                            type: 'suggestions',
                            sender: 'bot',
                            content: suggestionTexts
                        });
                    } else if (products) {
                        const productElements = products.querySelectorAll('.shop-spark-chatbot-product');
                        const productData = Array.from(productElements).map(prod => {
                            const title = prod.querySelector('a') ? prod.querySelector('a').textContent || '' : '';
                            const price = prod.querySelector('span') ? prod.querySelector('span').textContent || '' : '';
                            const img = prod.querySelector('img') ? prod.querySelector('img').src || '' : '';
                            const url = prod.querySelector('a') ? prod.querySelector('a').href || '' : '';
                            return { title, price, image: img, url: url };
                        });
                        // Check for show more button
                        let showMoreText = null;
                        let showMoreContext = null;
                        if (showMore) {
                            showMoreText = showMore.textContent;
                            // Save context for pagination
                            showMoreContext = showMore.dataset.ctx ? JSON.parse(showMore.dataset.ctx) : null;
                        }
                        messages.push({
                            type: 'products',
                            sender: 'bot',
                            content: productData,
                            showMore: showMoreText,
                            showMoreContext: showMoreContext
                        });
                    }
                });
                // Save the current ctx as well for pagination
                localStorage.setItem(`chatbot-history-ctx-${sid}`, JSON.stringify(ctx));
                localStorage.setItem(`chatbot-history-${sid}`, JSON.stringify(messages));
            }

            function loadChatHistory() {
                const savedHistory = localStorage.getItem(`chatbot-history-${sid}`);
                const savedCtx = localStorage.getItem(`chatbot-history-ctx-${sid}`);
                if (savedCtx) {
                    try {
                        ctx = JSON.parse(savedCtx);
                    } catch (e) { ctx = { q: '', cat: '', kw: [], tot: 0, pg: 0 }; }
                }
                if (savedHistory) {
                    try {
                        const messages = JSON.parse(savedHistory);
                        messages.forEach(msg => {
                            if (msg.type === 'message') {
                                add(msg.content, msg.sender, false);
                            } else if (msg.type === 'suggestions') {
                                addSuggestions(msg.content.map(text => ({ text, query: text.toLowerCase() })), false);
                            } else if (msg.type === 'products') {
                                // Restore products and show more button if present
                                const el = displayProducts(msg.content, false, false);
                                if (msg.showMore && el) {
                                    const more = document.createElement('div');
                                    more.classList.add('shop-spark-chatbot-show-more');
                                    const btn = document.createElement('button');
                                    btn.classList.add('shop-spark-chatbot-show-more-btn');
                                    btn.textContent = msg.showMore;
                                    // Restore context for pagination
                                    let pageCtx = msg.showMoreContext || ctx;
                                    btn.dataset.ctx = JSON.stringify(pageCtx);
                                    btn.addEventListener('click', () => {
                                        // Use the correct context for pagination
                                        ctx = pageCtx;
                                        add('View more products', 'user');
                                        chat('show more');
                                    });
                                    more.appendChild(btn);
                                    const pcont = el.querySelector('.shop-spark-chatbot-products');
                                    if (pcont) pcont.appendChild(more);
                                }
                            }
                        });
                        return true;
                    } catch (e) {}
                }
                return false;
            }

            function toggle() {
                if (p.classList.contains('active')) {
                    p.classList.remove('active');
                    setTimeout(() => p.style.display = 'none', 400);
                } else {
                    p.classList.add('active');
                    p.style.display = 'flex';
                    p.style.zIndex = '10000';
                    p.style.transform = 'translateY(30px) scale(0.8) rotateX(10deg)';
                    setTimeout(() => p.style.transform = 'translateY(0) scale(1) rotateX(0deg)', 50);
                }
            }

            b.addEventListener('click', toggle);

            // Close button with confirmation dialog
            c.addEventListener('click', () => {
                if (confirm('Are you sure you want to end the chat? This will clear your chat history.')) {
                    // Clear chat history
                    localStorage.removeItem(`chatbot-history-${sid}`);
                    localStorage.removeItem(`chatbot-history-ctx-${sid}`);
                    // Clear messages from UI
                    m.innerHTML = '';
                    // Reset history loaded flag
                    historyLoaded = false;
                    // Close the chatbot
                    p.classList.remove('active');
                    setTimeout(() => p.style.display = 'none', 400);
                }
            });

            document.addEventListener('click', e => {
                const cont = document.getElementById('shop-spark-chatbot');
                if (p.classList.contains('active') && !cont.contains(e.target)) {
                    p.classList.remove('active');
                    setTimeout(() => p.style.display = 'none', 400);
                }
            });

            function send() {
                const msg = i.value.trim();
                if (msg === '') return;

                add(msg, 'user');
                i.value = '';
                s.style.transform = 'scale(0.95)';
                setTimeout(() => s.style.transform = 'scale(1)', 150);

                chat(msg);
            }

            s.addEventListener('click', send);
            i.addEventListener('keypress', e => {
                if (e.key === 'Enter') send();
            });

            function add(msg, sender, saveHistory = true) {
                const el = document.createElement('div');
                el.classList.add('shop-spark-chatbot-message', sender);

                const ic = document.createElement('div');
                ic.classList.add('message-icon');
                ic.innerHTML = sender === 'user' ? '<div class="user-icon">👤</div>' : '<div class="bot-icon">🤖</div>';

                const bub = document.createElement('div');
                bub.classList.add('message-bubble');
                bub.textContent = msg;

                if (sender === 'user') {
                    bub.style.animation = 'modernMessageSlideIn 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                }

                el.appendChild(ic);
                el.appendChild(bub);
                m.appendChild(el);
                m.scrollTop = m.scrollHeight;

                if (saveHistory) {
                    saveChatHistory();
                }
            }

            // Load chat history when chatbot is first opened
            let historyLoaded = false;

            function initializeChat() {
                if (!historyLoaded) {
                    const hasHistory = loadChatHistory();
                    if (!hasHistory) {
                        fetchWelcome();
                    }
                    historyLoaded = true;
                }
            }

            function fetchWelcome() {
                const typing = document.createElement('div');
                typing.classList.add('shop-spark-chatbot-typing');
                typing.innerHTML = '<span></span><span></span><span></span>';
                m.appendChild(typing);
                m.scrollTop = m.scrollHeight;

                const shop = window.location.hostname;
                const t = Date.now();
                const url = `https://enrollment-installing-herald-plan.trycloudflare.com/api/chat?message=${encodeURIComponent('hi')}&shop=${encodeURIComponent(shop)}&session=${encodeURIComponent(sid)}&t=${t}&v=4&page=0&context=0`;

                fetch(url, { method: 'GET', headers: { 'Content-Type': 'application/json' } })
                    .then(r => r.ok ? r.json() : Promise.reject(`HTTP error! status: ${r.status}`))
                    .then(d => {
                        if (typing.parentNode) m.removeChild(typing);
                        const resp = d.message || 'Hello! Welcome to our store. I\'m here to help you find the perfect products. What can I assist you with today?';
                        add(resp, 'bot');
                        // After welcome, load collection suggestions from backend settings
                        fetchSuggestions();
                    })
                    .catch(() => {
                        if (typing.parentNode) m.removeChild(typing);
                        add('Hello! Welcome to our store. I\'m here to help you find the perfect products. What can I assist you with today?', 'bot');
                        // Even on failure, show collection suggestions
                        fetchSuggestions();
                    });
            }

            // Initialize chat when chatbot is opened
            b.addEventListener('click', () => {
                setTimeout(initializeChat, 100);
            });

            function fetchSuggestions() {
                const shop = window.location.hostname;
                const t = Date.now();
                const url = `https://enrollment-installing-herald-plan.trycloudflare.com/api/suggestions?shop=${encodeURIComponent(shop)}&t=${t}&v=1`;

                fetch(url, {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json' }
                    })
                    .then(r => r.ok ? r.json() : Promise.reject(`HTTP error! status: ${r.status}`))
                    .then(d => {
                        if (d.suggestions && d.suggestions.length > 0) {
                            addSuggestions(d.suggestions);
                        } else {
                            // If no suggestions from API, show a simple loading message
                            // The AI will generate suggestions when user interacts
                            addSuggestions([
                                { text: 'Browse all products', query: '' }
                            ]);
                        }
                    })
                    .catch(() => {
                        // If API fails, show minimal suggestions and let AI handle the rest
                        addSuggestions([
                            { text: 'Browse all products', query: '' }
                        ]);
                    });
            }

            function addSuggestions(sugs, saveHistory = true) {
                const cont = document.createElement('div');
                cont.classList.add('shop-spark-chatbot-suggestions');

                sugs.forEach(s => {
                    const btn = document.createElement('button');
                    btn.classList.add('shop-spark-chatbot-suggestion');
                    btn.textContent = s.text;
                    btn.addEventListener('click', () => {
                        const q = s.query;
                        add(s.text, 'user'); // Add the displayed text to user history

                        // Check if the query is a collection handle
                        if (q.startsWith('collection:')) {
                            const collectionHandle = q.replace('collection:', '');
                            chat('', collectionHandle); // Send empty message, but collection handle
                        } else if (q && q.trim() !== '') {
                            // For regular category queries (like 'perfume', 't shirt')
                            chat(q); // Send the query as message
                        } else {
                            // For "Browse all products" with empty query
                            chat('show all products');
                        }
                    });
                    cont.appendChild(btn);
                });

                const el = document.createElement('div');
                el.classList.add('shop-spark-chatbot-message', 'bot');

                const ic = document.createElement('div');
                ic.classList.add('message-icon');
                ic.innerHTML = '<div class="bot-icon">🤖</div>';

                el.appendChild(ic);
                el.appendChild(cont);
                m.appendChild(el);
                m.scrollTop = m.scrollHeight;

                if (saveHistory) {
                    saveChatHistory();
                }
            }

            function displayProducts(products, isNewSearch = true, saveHistory = true) {
                if (!products || products.length === 0) return;

                const pcont = document.createElement('div');
                pcont.classList.add('shop-spark-chatbot-products');

                products.forEach((prod, index) => {
                    const pel = document.createElement('div');
                    pel.classList.add('shop-spark-chatbot-product');

                    const img = document.createElement('img');
                    img.src = prod.image || 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODAiIGhlaWdodD0iODAiIHZpZXdCb3g9IjAgMCA4MCA4MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iODAiIGhlaWdodD0iODAiIGZpbGw9IiNGM0Y0RjYiLz48cGF0aCBkPSJNMjAgMjBINjBWNjBIMjBWMjBaIiBmaWxsPSIjRTVFN0VCIi8+PC9zdmc+';
                    img.alt = prod.title;
                    img.onerror = function() { this.style.display = 'none'; };

                    const info = document.createElement('div');
                    info.classList.add('shop-spark-chatbot-product-info');

                    const title = document.createElement('a');
                    // Build full URL if it's relative
                    const fullUrl = prod.url.startsWith('http') ? prod.url : `${window.location.origin}${prod.url}`;
                    title.href = fullUrl;
                    title.textContent = prod.title;
                    // Remove target="_blank" to open in same tab

                    const price = document.createElement('span');
                    price.textContent = prod.price;

                    const actions = document.createElement('div');
                    actions.classList.add('shop-spark-chatbot-product-actions');

                    const addBtn = document.createElement('button');
                    addBtn.classList.add('shop-spark-chatbot-add-btn');
                    addBtn.textContent = 'ADD';
                    addBtn.addEventListener('click', () => {
                        addToCart(prod, addBtn, info);
                    });

                    const checkBtn = document.createElement('button');
                    checkBtn.classList.add('shop-spark-chatbot-check-btn');
                    checkBtn.textContent = 'Check Now';
                    checkBtn.addEventListener('click', () => {
                        // Open in same tab instead of new tab
                        window.location.href = fullUrl;
                    });

                    actions.appendChild(addBtn);
                    actions.appendChild(checkBtn);
                    info.appendChild(title);
                    info.appendChild(price);
                    info.appendChild(actions);
                    pel.appendChild(img);
                    pel.appendChild(info);
                    pcont.appendChild(pel);
                });

                function addToCart(product, button, infoContainer) {
                    button.textContent = 'CHECKING...';
                    button.disabled = true;

                    // Prefer using variants provided by backend mapping
                    const variants = Array.isArray(product.variants) ? product.variants : [];
                    const totalVariants = typeof product.totalVariants === 'number' ? product.totalVariants : variants.length;
                    const availableVariants = variants.filter(v => v && v.available);

                    // If product clearly has multiple variants and there isn't an obvious single available choice, send to PDP
                    if (totalVariants > 1 && availableVariants.length !== 1) {
                        button.textContent = 'VIEW OPTIONS';
                        button.style.background = 'linear-gradient(135deg, var(--neon-blue) 0%, var(--neon-purple) 100%)';
                        button.style.borderColor = 'var(--neon-blue)';
                        button.disabled = false;
                        setTimeout(() => {
                            const fullUrl = product.url.startsWith('http') ? product.url : `${window.location.origin}${product.url}`;
                            window.location.href = fullUrl;
                        }, 500);
                        return;
                    }

                    // Determine variant to add
                    let variantId = null;
                    if (availableVariants.length >= 1) {
                        variantId = availableVariants[0].id;
                    } else if (variants.length === 1 && variants[0] && variants[0].id) {
                        variantId = variants[0].id;
                    } else if (product.variant_id) {
                        variantId = product.variant_id; // fallback if backend provided it
                    }

                    if (!variantId) {
                        button.textContent = 'OUT OF STOCK';
                        button.style.background = 'linear-gradient(135deg, #ff4757 0%, #ff3742 100%)';
                        button.style.borderColor = '#ff4757';
                        setTimeout(() => {
                            button.textContent = 'ADD';
                            button.disabled = false;
                            button.style.background = 'linear-gradient(135deg, var(--neon-blue) 0%, var(--neon-purple) 100%)';
                            button.style.borderColor = 'var(--neon-blue)';
                        }, 2000);
                        return;
                    }

                    // Convert GID to numeric variant ID if needed
                    if (typeof variantId === 'string' && variantId.includes('gid://shopify/ProductVariant/')) {
                        variantId = variantId.split('/').pop();
                    }

                    fetch('/cart/add.js', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json'
                            },
                            body: JSON.stringify({ id: variantId, quantity: 1 })
                        })
                        .then(response => {
                            if (!response.ok) {
                                return response.json().then(errorData => {
                                    throw new Error(`HTTP ${response.status}: ${errorData.message || 'Unknown error'}`);
                                });
                            }
                            return response.json();
                        })
                        .then(data => {
                            button.textContent = 'ADDED!';
                            button.style.background = 'linear-gradient(135deg, var(--neon-green) 0%, #059669 100%)';
                            button.style.borderColor = 'var(--neon-green)';

                            const successMsg = document.createElement('div');
                            successMsg.classList.add('shop-spark-chatbot-success');
                            successMsg.textContent = `✓ ${product.title} added to cart!`;
                            infoContainer.appendChild(successMsg);

                            updateCartCount();
                            setTimeout(() => {
                                openCartDrawer();
                            }, 1000);

                            setTimeout(() => {
                                button.textContent = 'ADD';
                                button.disabled = false;
                                button.style.background = 'linear-gradient(135deg, var(--neon-blue) 0%, var(--neon-purple) 100%)';
                                button.style.borderColor = 'var(--neon-blue)';
                                if (successMsg.parentNode) successMsg.parentNode.removeChild(successMsg);
                            }, 2000);
                        })
                        .catch(error => {
                            button.textContent = 'ERROR';
                            button.style.background = 'linear-gradient(135deg, #ff4757 0%, #ff3742 100%)';
                            button.style.borderColor = '#ff4757';
                            setTimeout(() => {
                                button.textContent = 'ADD';
                                button.disabled = false;
                                button.style.background = 'linear-gradient(135deg, var(--neon-blue) 0%, var(--neon-purple) 100%)';
                                button.style.borderColor = 'var(--neon-blue)';
                            }, 2000);
                        });
                }

                function updateCartCount() {
                    fetch('/cart.js')
                        .then(response => response.json())
                        .then(cart => {
                            const itemCount = cart.item_count;
                            const cartCountSelectors = [
                                '.cart-count-badge', '.cart-count', '[data-cart-count]', '.cart-count-number',
                                '.cart-badge', '.cart-icon-count', '.header__cart-count', '.cart__count',
                                '.cart-count-indicator', '.cart-bubble', '.cart-item-count', '.cart-count-text',
                                '.cart-count-display', '.cart-count-wrapper', '.cart-count-container', '.cart-count-element'
                            ];

                            cartCountSelectors.forEach(selector => {
                                const elements = document.querySelectorAll(selector);
                                elements.forEach(el => {
                                    el.textContent = itemCount;
                                    el.style.display = itemCount > 0 ? 'inline-block' : 'none';
                                    if (el.classList.contains('hidden') && itemCount > 0) {
                                        el.classList.remove('hidden');
                                    }
                                    if (!el.classList.contains('hidden') && itemCount === 0) {
                                        el.classList.add('hidden');
                                    }
                                });
                            });

                            const cartUpdateEvent = new CustomEvent('custom:cart-updated', {
                                detail: { itemCount: itemCount }
                            });
                            document.dispatchEvent(cartUpdateEvent);
                        })
                        .catch(error => {});
                }

                function openCartDrawer() {
                    setTimeout(() => {
                        window.location.href = '/cart';
                    }, 500);
                }

                const el = document.createElement('div');
                el.classList.add('shop-spark-chatbot-message', 'bot');

                const ic = document.createElement('div');
                ic.classList.add('message-icon');
                ic.innerHTML = '<div class="bot-icon">🤖</div>';

                el.appendChild(ic);
                el.appendChild(pcont);
                m.appendChild(el);
                m.scrollTop = m.scrollHeight;

                if (saveHistory) {
                    saveChatHistory();
                }

                return el;
            }

            function chat(msg, collectionHandle = null) {
                const typing = document.createElement('div');
                typing.classList.add('shop-spark-chatbot-typing');
                typing.innerHTML = '<span></span><span></span><span></span>';
                m.appendChild(typing);
                m.scrollTop = m.scrollHeight;

                let q = msg,
                    pg = 0,
                    useContext = false;
                const lowerMsg = msg.toLowerCase();

                if (lowerMsg.includes('more like this') || lowerMsg.includes('show more')) {
                    if (ctx.q) {
                        q = ctx.q;
                        pg = ctx.pg + 1;
                        ctx.pg = pg;
                        useContext = true;
                    } else {
                        // Handle case when no context exists
                    }
                } else if (lowerMsg.includes('different colors') || lowerMsg.includes('other colors')) {
                    if (ctx.q) {
                        q = ctx.q + ' different colors';
                        useContext = true;
                    } else {
                        // Handle case when no context exists
                    }
                } else if (lowerMsg.includes('trending') || lowerMsg.includes('popular')) {
                    q = 'trending popular products';
                } else if (lowerMsg.includes('deals') || lowerMsg.includes('discounts')) {
                    q = 'deals discounts sale';
                }

                const shop = window.location.hostname;
                const t = Date.now();
                const url = `https://enrollment-installing-herald-plan.trycloudflare.com/api/chat?message=${encodeURIComponent(q)}&shop=${encodeURIComponent(shop)}&session=${encodeURIComponent(sid)}&t=${t}&v=4&page=${pg}&context=${useContext ? '1' : '0'}${collectionHandle ? `&collection=${encodeURIComponent(collectionHandle)}` : ''}`;
        
        fetch(url, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' }
        })
        .then(r => r.ok ? r.json() : Promise.reject(`HTTP error! status: ${r.status}`))
        .then(d => {
            if (typing.parentNode) m.removeChild(typing);
            
            if (d.sessionId) {
                sid = d.sessionId;
                localStorage.setItem('chatbot-session', sid);
            }
            
            const resp = d.message || 'Hello! I\'m here to help you find the perfect products. What are you looking for today?';
            add(resp, 'bot');
            
            if (d.products && d.products.length > 0 && !d.isConversational) {
                if (!useContext) {
                    ctx = { q: q, cat: d.category || '', kw: d.keywords || [], tot: d.totalProducts || d.products.length, pg: 0 };
                }
                
                const productEl = displayProducts(d.products, true);
                
                if (d.totalProducts > 12 && pg === 0) {
                    const more = document.createElement('div');
                    more.classList.add('shop-spark-chatbot-show-more');
                    
                    const btn = document.createElement('button');
                    btn.classList.add('shop-spark-chatbot-show-more-btn');
                    btn.textContent = `View More Products (${d.totalProducts - 12} more)`;
                    btn.dataset.ctx = JSON.stringify(ctx);
                    btn.addEventListener('click', () => {
                        ctx = JSON.parse(btn.dataset.ctx);
                        add('View more products', 'user');
                        chat('show more');
                    });
                    
                    more.appendChild(btn);
                    const pcont = productEl.querySelector('.shop-spark-chatbot-products');
                    if (pcont) pcont.appendChild(more);
                } else if (d.totalProducts > 12 && pg > 0) {
                    const more = document.createElement('div');
                    more.classList.add('shop-spark-chatbot-show-more');
                    
                    const btn = document.createElement('button');
                    btn.classList.add('shop-spark-chatbot-show-more-btn');
                    
                    const remaining = d.totalProducts - (pg + 1) * 12;
                    if (remaining > 0) {
                        btn.textContent = `View More Products (${remaining} more)`;
                        btn.dataset.ctx = JSON.stringify(ctx);
                        btn.addEventListener('click', () => {
                            ctx = JSON.parse(btn.dataset.ctx);
                            add('View more products', 'user');
                            chat('show more');
                        });
                        
                        more.appendChild(btn);
                        const pcont = productEl.querySelector('.shop-spark-chatbot-products');
                        if (pcont) pcont.appendChild(more);
                    }
                }
            } else if (useContext && d.products.length === 0) {
                add('That\'s all the products I found for your search. Would you like me to help you find something else?', 'bot');
            }
            // Show lightweight follow-up line from backend to keep conversation natural
            if (d.followUp) {
                add(d.followUp, 'bot');
            }
            
            // Removed follow-up suggestion block per request
        })
        .catch(e => {
            if (typing.parentNode) m.removeChild(typing);
            add('I apologize, but I\'m experiencing some technical difficulties. Please try again in a moment!', 'bot');
        });
    }

    function addContextual(sugs) { return; }

    function addFollowUp() { return; }

    function fetchProductSuggestions(q) {
        chat(q);
    }
});