import confetti from 'canvas-confetti';

const userAvatar = document.getElementById('user-avatar');
const imageContainer = document.querySelector('.image-container');
const userNameDisplay = document.getElementById('user-name-display');
const spikyBackgroundPath = document.querySelector('.spiky-background path');
const guessInput = document.getElementById('guess-input');
const guessButton = document.getElementById('guess-button');
const nextButton = document.getElementById('next-button');
const profileButton = document.getElementById('profile-button');
const messageDisplay = document.getElementById('message-display');
const scoreDisplay = document.getElementById('score-display');
const difficultyDisplay = document.getElementById('difficulty-display');
const difficultyButtons = document.querySelectorAll('.difficulty-btn');

let randomUser = null;
let currentUser = null;
let score = 0;
let guessMade = false; // Flag to track if a guess has been made for the current user
let difficulty = 'easy'; // Default difficulty

function generateSpikyPath(numSpikes = 24, innerRadius = 70, outerRadius = 100, centerX = 100, centerY = 100) {
    let pathData = '';
    const angleStep = (Math.PI * 2) / numSpikes;

    for (let i = 0; i < numSpikes; i++) {
        const angle = i * angleStep;
        const radius = (i % 2 === 0) ? outerRadius : innerRadius;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;

        if (i === 0) {
            pathData += `M ${x} ${y}`;
        } else {
            pathData += ` L ${x} ${y}`;
        }
    }
    pathData += ' Z'; // Close the path
    return pathData;
}

async function fetchRandomUserList(username, type) {
    try {
        const response = await fetch(`/api/v1/users/${username}/${type}?limit=100`);
        if (!response.ok) {
            // Avoid throwing for 404 specifically if the user exists but has no followers/following
            if (response.status === 404) {
                console.warn(`${type} list not found for ${username}, likely empty.`);
                return [];
            }
            throw new Error(`Failed to fetch ${type}: ${response.status} ${response.statusText}`);
        }
        const data = await response.json();
        // Check the correct structure based on the API schema
        if (type === 'followers') {
            return data.followers?.data || [];
        } else if (type === 'following') {
            return data.following?.data || [];
        }
        return [];
    } catch (error) {
        console.error(`Error fetching ${type}:`, error);
        return []; // Return empty array on error
    }
}

async function getRandomUser() {
    try {
        // Get the current user
        currentUser = await window.websim.getUser();
        if (!currentUser || !currentUser.username) {
            console.warn("Could not get current user info or username is null.");
            return await getRandomUserFromTrending();
        }

        // Choose method based on difficulty
        switch(difficulty) {
            case 'easy':
                return await getEasyModeUser(currentUser.username);
            case 'medium':
                return await getMediumModeUser(currentUser.username);
            case 'hard':
                return await getHardModeUser();
            default:
                return await getEasyModeUser(currentUser.username);
        }
    } catch (error) {
        console.error("Error getting random user:", error);
        return await getRandomUserFromTrending();
    }
}

async function getEasyModeUser(username) {
    // This is the original method - get user from direct followers/following
    const fetchType = Math.random() < 0.5 ? 'followers' : 'following';
    let userList = await fetchRandomUserList(username, fetchType);

    // If the first list is empty, try the other one
    if (userList.length === 0) {
        console.warn(`No ${fetchType} found for ${username}. Trying ${fetchType === 'followers' ? 'following' : 'followers'}.`);
        const alternativeFetchType = fetchType === 'followers' ? 'following' : 'followers';
        userList = await fetchRandomUserList(username, alternativeFetchType);
    }

    if (userList.length > 0) {
        const randomIndex = Math.floor(Math.random() * userList.length);
        const userData = userList[randomIndex]?.follow?.user;

        if (userData && userData.username && userData.avatar_url) {
            console.log(`[Easy Mode] Selected user from ${fetchType}: ${userData.username}`);
            return userData;
        }
    }
    
    console.warn(`No suitable users found in easy mode for ${username}.`);
    return await getRandomUserFromTrending();
}

async function getMediumModeUser(username) {
    // Medium mode: get one level deeper - follower of follower or following of following
    try {
        // First get a random follower or following
        const fetchType = Math.random() < 0.5 ? 'followers' : 'following';
        let firstLevelUsers = await fetchRandomUserList(username, fetchType);
        
        // If empty, try the other list
        if (firstLevelUsers.length === 0) {
            const alternativeFetchType = fetchType === 'followers' ? 'following' : 'followers';
            firstLevelUsers = await fetchRandomUserList(username, alternativeFetchType);
        }
        
        if (firstLevelUsers.length === 0) {
            console.warn("No first level connections found for medium mode.");
            return await getRandomUserFromTrending();
        }

        // Get a random user from first level
        const randomFirstLevelIndex = Math.floor(Math.random() * firstLevelUsers.length);
        const firstLevelUser = firstLevelUsers[randomFirstLevelIndex]?.follow?.user;
        
        if (!firstLevelUser || !firstLevelUser.username) {
            console.warn("Invalid first level user for medium mode.");
            return await getRandomUserFromTrending();
        }
        
        // Now get that user's connections (second level)
        const secondFetchType = Math.random() < 0.5 ? 'followers' : 'following';
        const secondLevelUsers = await fetchRandomUserList(firstLevelUser.username, secondFetchType);
        
        if (secondLevelUsers.length === 0) {
            console.warn(`No ${secondFetchType} found for medium mode second level.`);
            return await getEasyModeUser(username); // Fall back to easy mode
        }
        
        // Get a random user from second level
        const randomSecondLevelIndex = Math.floor(Math.random() * secondLevelUsers.length);
        const secondLevelUser = secondLevelUsers[randomSecondLevelIndex]?.follow?.user;
        
        if (secondLevelUser && secondLevelUser.username && secondLevelUser.avatar_url) {
            console.log(`[Medium Mode] Selected second level user: ${secondLevelUser.username}`);
            return secondLevelUser;
        } else {
            console.warn("Invalid second level user for medium mode.");
            return await getEasyModeUser(username);
        }
    } catch (error) {
        console.error("Error in medium mode:", error);
        return await getEasyModeUser(username);
    }
}

async function getHardModeUser() {
    // Hard mode: try to go deep or use trending/search
    try {
        // We'll use a mixed approach for hard mode:
        // Option 1: Try to go through random trending profiles
        const response = await fetch('/api/v1/feed/trending?limit=50');
        if (!response.ok) throw new Error("Failed to fetch trending for hard mode");
        
        const data = await response.json();
        const sites = data?.feed?.data || [];
        
        if (sites.length === 0) {
            console.warn("No trending sites found for hard mode.");
            return await getRandomUserFromTrending();
        }
        
        // Get random site creators and try to go deeper from there
        const attempts = Math.min(5, sites.length);
        for (let i = 0; i < attempts; i++) {
            const randomSiteIndex = Math.floor(Math.random() * sites.length);
            const siteOwner = sites[randomSiteIndex]?.site?.owner;
            
            if (!siteOwner || !siteOwner.username) continue;
            
            // Try to get 5th level deep by traversing connections randomly
            let currentUser = siteOwner;
            let depth = 0;
            const maxDepth = Math.floor(Math.random() * 4) + 2; // Random depth between 2-5
            
            while (depth < maxDepth) {
                const fetchType = Math.random() < 0.5 ? 'followers' : 'following';
                const connections = await fetchRandomUserList(currentUser.username, fetchType);
                
                if (connections.length === 0) break;
                
                const randomIndex = Math.floor(Math.random() * connections.length);
                const nextUser = connections[randomIndex]?.follow?.user;
                
                if (!nextUser || !nextUser.username) break;
                currentUser = nextUser;
                depth++;
            }
            
            if (depth > 0 && currentUser && currentUser.username && currentUser.avatar_url) {
                console.log(`[Hard Mode] Found user ${currentUser.username} at depth ${depth}`);
                return currentUser;
            }
        }
        
        // If we couldn't go deep enough, use trending
        console.warn("Could not go deep enough in hard mode, using fallback.");
        return await getRandomUserFromTrending();
        
    } catch (error) {
        console.error("Error in hard mode:", error);
        return await getRandomUserFromTrending();
    }
}

async function getRandomUserFromTrending() {
    try {
        const response = await fetch('/api/v1/feed/trending?limit=20'); // Fetch a few trending sites
        if (!response.ok) throw new Error(`Failed to fetch trending feed: ${response.statusText}`);
        const trendingData = await response.json();
        const sites = trendingData?.feed?.data;

        if (!sites || sites.length === 0) {
            console.error("Trending feed is empty or invalid.");
            return null; // No users found
        }

        // Filter out sites without a valid owner
        const validSites = sites.filter(siteData =>
            siteData?.site?.owner &&
            siteData.site.owner.username &&
            siteData.site.owner.avatar_url
        );

        if (validSites.length === 0) {
            console.error("No valid users found in the trending feed sample.");
            return null;
        }

        // Pick a random site from the valid ones and get its owner
        const randomSite = validSites[Math.floor(Math.random() * validSites.length)];
        const owner = randomSite.site.owner;

        console.log("Using user from trending feed:", owner.username);
        return owner;

    } catch(error) {
        console.error("Error fetching user from trending feed:", error);
        return null;
    }
}

async function initializeGame() {
    // Generate spiky background SVG path
    const pathD = generateSpikyPath(24, 75, 100); // Adjust parameters as needed
    spikyBackgroundPath.setAttribute('d', pathD);

    // Reset state
    guessInput.value = '';
    messageDisplay.textContent = '';
    messageDisplay.className = 'message'; // Reset classes
    userNameDisplay.textContent = '???'; // Reset display text
    imageContainer.classList.add('hidden'); // Ensure it starts hidden
    guessButton.disabled = true; // Disable until user is loaded
    guessInput.disabled = true;
    nextButton.disabled = true;
    profileButton.disabled = true; // Disable profile button
    guessMade = false;

    // Update difficulty display
    difficultyDisplay.textContent = `Mode: ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}`;

    // Show loading message
    messageDisplay.textContent = 'Loading user...';

    randomUser = await getRandomUser();

    if (randomUser && randomUser.avatar_url && randomUser.username) {
        userAvatar.src = randomUser.avatar_url;
        userAvatar.alt = `Guess who?`;
        console.log("User to guess:", randomUser.username); // For debugging
        guessButton.disabled = false; // Enable guessing
        guessInput.disabled = false;
        guessInput.focus(); // Focus input field
        messageDisplay.textContent = ''; // Clear loading message
    } else {
        userNameDisplay.textContent = 'Error';
        userAvatar.alt = 'Error loading user';
        userAvatar.src = ''; // Clear image
        messageDisplay.textContent = 'Could not load a user. Try refreshing.';
        messageDisplay.className = 'message error';
        console.error("Failed to load a random user.");
        // Keep buttons disabled
    }
}

function handleGuess() {
    if (!randomUser || guessMade) return; // Don't allow guess if no user or already guessed

    const userGuess = guessInput.value.trim().toLowerCase();
    const correctUsername = randomUser.username.toLowerCase();
    guessMade = true; // Mark that a guess has been made

    // Reveal the user info regardless of correct/incorrect guess
    imageContainer.classList.remove('hidden');
    userNameDisplay.textContent = `@${randomUser.username}`;

    // Disable guessing controls, enable next button and profile button
    guessInput.disabled = true;
    guessButton.disabled = true;
    nextButton.disabled = false;
    profileButton.disabled = false;
    
    // Set up profile button to link to the correct URL
    profileButton.onclick = () => {
        window.open(`https://websim.ai/@${randomUser.username}`, '_blank');
    };

    if (userGuess === correctUsername) {
        // Correct Guess
        score++;
        scoreDisplay.textContent = `Score: ${score}`;
        messageDisplay.textContent = 'Correct!';
        messageDisplay.className = 'message success';

        // Fun confetti effect!
        triggerConfetti();

    } else {
        // Incorrect Guess
        messageDisplay.textContent = `Nope! It was @${randomUser.username}.`;
        messageDisplay.className = 'message error';
        // No need to clear input or shake anymore, the turn is over.
    }
}

function triggerConfetti() {
     const rect = userAvatar.getBoundingClientRect();
     const originX = (rect.left + rect.right) / 2 / window.innerWidth;
     const originY = (rect.top + rect.bottom) / 2 / window.innerHeight;

     confetti({
         particleCount: 150,
         spread: 90,
         origin: { x: originX, y: originY },
         angle: 90, // Straight up
         startVelocity: 30
     });
}

function setDifficulty(newDifficulty) {
    difficulty = newDifficulty;
    
    // Update button styles
    difficultyButtons.forEach(btn => {
        if (btn.dataset.difficulty === difficulty) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    // Update display text
    difficultyDisplay.textContent = `Mode: ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}`;
    
    // Reset game with new difficulty
    loadNextUser();
}

function loadNextUser() {
    initializeGame(); // Re-initialize to get a new user and reset state
}

// Event Listeners
guessButton.addEventListener('click', handleGuess);
nextButton.addEventListener('click', loadNextUser);
guessInput.addEventListener('keypress', function(event) {
    // Allow submitting with Enter key
    if (event.key === 'Enter' && !guessButton.disabled) {
        handleGuess();
    }
});

// Difficulty button event listeners
difficultyButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        if (btn.dataset.difficulty !== difficulty) {
            setDifficulty(btn.dataset.difficulty);
        }
    });
});

// Initialize
initializeGame();

// Add shake animation CSS (can be in style.css too)
const styleSheet = document.createElement("style")
styleSheet.type = "text/css"
styleSheet.innerText = `
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
  20%, 40%, 60%, 80% { transform: translateX(5px); }
}
.shake {
  animation: shake 0.5s ease-in-out;
}
`;
document.head.appendChild(styleSheet);