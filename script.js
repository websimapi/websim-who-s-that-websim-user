import confetti from 'canvas-confetti';

const userAvatar = document.getElementById('user-avatar');
const imageContainer = document.querySelector('.image-container');
const userNameDisplay = document.getElementById('user-name-display');
const spikyBackgroundPath = document.querySelector('.spiky-background path');
const guessInput = document.getElementById('guess-input');
const guessButton = document.getElementById('guess-button');
const nextButton = document.getElementById('next-button');
const messageDisplay = document.getElementById('message-display');
const scoreDisplay = document.getElementById('score-display');

let randomUser = null;
let currentUser = null;
let score = 0;
let guessMade = false; // Flag to track if a guess has been made for the current user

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
        // Prioritize followers/following of the current user if available
        currentUser = await window.websim.getUser();
        if (currentUser && currentUser.username) {
            const fetchType = Math.random() < 0.5 ? 'followers' : 'following';
            let userList = await fetchRandomUserList(currentUser.username, fetchType);

            // If the first list is empty, try the other one
            if (userList.length === 0) {
                console.warn(`No ${fetchType} found for ${currentUser.username}. Trying ${fetchType === 'followers' ? 'following' : 'followers'}.`);
                const alternativeFetchType = fetchType === 'followers' ? 'following' : 'followers';
                userList = await fetchRandomUserList(currentUser.username, alternativeFetchType);
            }

            if (userList.length > 0) {
                 const randomIndex = Math.floor(Math.random() * userList.length);
                 // Access the user object correctly within the 'follow' object
                 const userData = userList[randomIndex]?.follow?.user;

                if (userData && userData.username && userData.avatar_url) {
                     console.log(`Selected user from ${fetchType}: ${userData.username}`);
                     return userData;
                 } else {
                     console.warn("Selected user data incomplete from followers/following list.");
                 }
            } else {
                 console.warn(`No followers or following found for ${currentUser.username}.`);
            }
        } else {
           console.warn("Could not get current user info or username is null.");
        }

        // Fallback to trending if no user found via followers/following
        console.log("Falling back to trending feed to find a user.");
        return await getRandomUserFromTrending();

    } catch (error) {
        console.error("Error getting random user:", error);
        // Final fallback attempt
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
    guessMade = false;

    randomUser = await getRandomUser();

    if (randomUser && randomUser.avatar_url && randomUser.username) {
        userAvatar.src = randomUser.avatar_url;
        userAvatar.alt = `Guess who?`;
        console.log("User to guess:", randomUser.username); // For debugging
        guessButton.disabled = false; // Enable guessing
        guessInput.disabled = false;
        guessInput.focus(); // Focus input field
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

    // Reveal the user regardless of the guess outcome now
    imageContainer.classList.remove('hidden');
    userNameDisplay.textContent = `@${randomUser.username}`;

    // Disable guessing elements after the guess
    guessInput.disabled = true;
    guessButton.disabled = true;
    nextButton.disabled = false; // Enable next button
    guessMade = true; // Mark guess as made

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
        messageDisplay.textContent = `Nope! The user was @${randomUser.username}. No points awarded.`;
        messageDisplay.className = 'message error';
        // Optionally shake the input or provide feedback (can be removed if revealing immediately)
        // imageContainer.classList.add('shake');
        // setTimeout(() => imageContainer.classList.remove('shake'), 500);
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