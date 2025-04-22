import confetti from 'canvas-confetti';

const userAvatar = document.getElementById('user-avatar');
const imageContainer = document.querySelector('.image-container');
const userNameDisplay = document.getElementById('user-name-display');
const revealButton = document.getElementById('reveal-button');
const spikyBackgroundPath = document.querySelector('.spiky-background path');

let randomUser = null;
let currentUser = null;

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
            throw new Error(`Failed to fetch ${type}: ${response.statusText}`);
        }
        const data = await response.json();
        return data[type]?.data || [];
    } catch (error) {
        console.error(`Error fetching ${type}:`, error);
        return []; // Return empty array on error
    }
}

async function getRandomUser() {
    try {
        currentUser = await window.websim.getUser();
        if (!currentUser || !currentUser.username) {
           console.warn("Could not get current user info. Fetching from trending feed.");
           return getRandomUserFromTrending(); // Fallback if user info not available
        }

        const fetchType = Math.random() < 0.5 ? 'followers' : 'following';
        let userList = await fetchRandomUserList(currentUser.username, fetchType);

        // If the first list is empty, try the other one
        if (userList.length === 0) {
            console.warn(`No ${fetchType} found for ${currentUser.username}. Trying ${fetchType === 'followers' ? 'following' : 'followers'}.`);
            const alternativeFetchType = fetchType === 'followers' ? 'following' : 'followers';
            userList = await fetchRandomUserList(currentUser.username, alternativeFetchType);
        }

        // If still empty, fallback to trending
        if (userList.length === 0) {
             console.warn(`No followers or following found for ${currentUser.username}. Fetching from trending feed.`);
             return getRandomUserFromTrending();
        }

        const randomIndex = Math.floor(Math.random() * userList.length);
        const userData = userList[randomIndex][fetchType === 'followers' ? 'follow' : 'follow']?.user; // Adjust based on API response structure

        if (!userData || !userData.username || !userData.avatar_url) {
             console.warn("Selected user data incomplete. Falling back to trending.");
             return getRandomUserFromTrending();
        }
         return userData;

    } catch (error) {
        console.error("Error getting current user or their connections:", error);
         return getRandomUserFromTrending(); // Fallback on any error
    }
}

async function getRandomUserFromTrending() {
    try {
        const response = await fetch('/api/v1/feed/trending?limit=20'); // Fetch a few trending sites
        if (!response.ok) throw new Error('Failed to fetch trending feed');
        const trendingData = await response.json();
        const sites = trendingData?.feed?.data;

        if (!sites || sites.length === 0) {
            console.error("Trending feed is empty.");
            return null; // No users found
        }

        // Pick a random site and get its owner
        const randomSite = sites[Math.floor(Math.random() * sites.length)];
        const owner = randomSite?.site?.owner;

         if (!owner || !owner.username || !owner.avatar_url) {
            console.warn("Trending site owner data incomplete.");
            // Try another one recursively (or just return null)
            return getRandomUserFromTrending(); // Could lead to stack overflow if feed is bad, but simple for now
        }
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


    randomUser = await getRandomUser();

    if (randomUser && randomUser.avatar_url && randomUser.username) {
        userAvatar.src = randomUser.avatar_url;
        userAvatar.alt = `Guess who?`;
        userNameDisplay.textContent = 'User'; // Reset display text
        imageContainer.classList.add('hidden'); // Ensure it starts hidden
        revealButton.disabled = false; // Enable button
    } else {
        userNameDisplay.textContent = 'Error';
        userAvatar.alt = 'Error loading user';
         userAvatar.src = ''; // Clear image
        revealButton.disabled = true; // Disable button if no user found
        console.error("Failed to load a random user.");
    }
}

function revealUser() {
    if (!randomUser) return;

    imageContainer.classList.remove('hidden');
    userNameDisplay.textContent = `@${randomUser.username}`;
    revealButton.disabled = true; // Disable after reveal

    // Fun confetti effect!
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

revealButton.addEventListener('click', revealUser);

// Initialize
initializeGame();

