// Jupiter 2 mobile authentication and other API support
//

const DEVICE_COOKIE = "jupiterDeviceID";

let bizID;

bizRegistrations = [];	// list of Business IDs this user is registered with

let appToken;			// application token for Jupiter graph

let userMobile;         // user's mobile number E164 unique ID
                        // (the server no longer returns the SMS code or a device
                        // token from /auth/; /register/ checks the code and mints
                        // the token — see verifyAuthenticationCode)

let userToken;			// authenticated user token (device cookie)
let userProfile;

// server URL might get overwritten with a local URL for testing
// var serverURL = 'https://ec2-18-116-237-20.us-east-2.compute.amazonaws.com';
var serverURL = 'https://api.badjupiter.cloud';

const apiUserProfile = '/userprofile/';
const apiAuthMobile = '/auth/';
const apiAuthRegister = '/register/';
const apiRegisterBiz = '/register-biz/';

function getCookie() {
	
	const value = `; ${document.cookie}`;
	const parts = value.split(`; ${DEVICE_COOKIE}=`);
	if (parts.length === 2) return parts.pop().split(';').shift();
}

userToken = getCookie();

// global variable to track authentication status

var isAuthenticated = false;

async function checkLocalConfig() {
	console.log("Check for local config info (server URL etc. - local.json");
	
	try {
		const response = await fetch('local.json');
		if (!response.ok) {
			console.error("Failed to fetch a local config file.");
			return false;
		}
		
		const config = await response.json();
		if (config['apiserver']) {
			serverURL = config['apiserver'];
			console.log("local config - API server:", serverURL);
		}
		return true;
	} catch (error) {
		console.error("Error loading local config file:", error);
		return false;
	}
}

async function fetchUserProfile(apptoken, usertoken) {
	
	if (usertoken) {
		console.log(`fetching profile: ${bizID}/${apptoken} (user token ${usertoken})`);
	} else {
		console.log(`fetching profile: ${bizID}/${apptoken} (no user token found)`);
	}
	
	biz_id = bizID; // for now... API is picky
	return fetch(serverURL+apiUserProfile, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({ apptoken, biz_id, usertoken })
	})
	.then(response => response.json())
	.then(data => {
		return data;
	})
	.catch(error => {
		console.error("Error fetching user profile:", error);
		return null;
	});
}

// Jupiter 2 Authentication Initialization
// can be used by any app or website requiring Jupiter 2 mobile auth
//
// app token identifies the "app" (or site, page, whatever) and
// bizid is the Business entity in the graph
//

async function j2AuthInit(bizid,apptok) {

	console.log(`Jupiter 2 authentication init... (app token ${apptok})`)

	bizID = bizid;			// global
	appToken = apptok;	// global
	
	if (!bizid || !apptok) {

		console.error(`need a biz id and an app token to init`);
		return		
	}	
	
	await checkLocalConfig();

	userProfile = await fetchUserProfile(appToken, userToken);
			
	console.log("user profile:",userProfile);
	
	if (userProfile.user) {                
		isAuthenticated = true;
	}
}

//	requestAuthenticationCode(phonenumber).then(mobile => {
//		if (mobile) {
//		// Code was texted; ask the user to type it in
//		} else {
//			// Sending failed
//		}
//	});
//
// The server texts the code and returns only the normalized mobile. It no
// longer returns the code itself (that made the SMS pointless), so success
// is "HTTP OK + a mobile back", not "got an authcode".
function requestAuthenticationCode(phoneNumber, bizid) {
	return fetch(serverURL + apiAuthMobile, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({ mobile: phoneNumber, bizid: bizid || bizID })
	})
	.then(async response => {
		const data = await response.json().catch(() => ({}));
		if (!response.ok || !data?.mobile) {
			console.error("AUTH: code not sent", response.status, data?.detail);
			return null;
		}
		userMobile = data.mobile;
		return userMobile;
	})
	.catch(error => {
		console.error('Error:', error);
		return null;
	});
}

// The server checks the code (single-use, expiring, attempt-capped) and, only
// if it's right, mints and returns the device token we store as the cookie.
async function verifyAuthenticationCode(userCode) {

	if (!userMobile || !userCode || !userCode.trim()) {
		isAuthenticated = false;
		return isAuthenticated;
	}

	try {
		const response = await fetch(serverURL + apiAuthRegister, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				mobile: userMobile,
				code: userCode.trim()
			})
		});

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({}));
			throw new Error(`Error: ${response.status} - ${errorData.detail}`);
		}

		const responseData = await response.json();
		if (!responseData?.token) throw new Error("no device token returned");

		isAuthenticated = true;
		setCookie(responseData.token, 90); // matches the server's 90-day token TTL
		userToken = getCookie();

		userProfile = await fetchUserProfile(appToken, userToken);

		console.log("AUTH!", userProfile);
		return isAuthenticated;
	} catch (error) {
		console.error('AUTH VERIFY:', error);
		isAuthenticated = false;
		return isAuthenticated;
	}
}

function getUserBusinessRegs(ph) {
	
	// hit the server to get a list of Business registrations for this phone number
	console.log(`TO DO: load Business registrations for ${ph}`);
}

function registerBusinessUser() {
	
	console.log(`registerBusinessUser in graph: ${userMobile}/${bizID}`)	
	
	if (userMobile && bizID) {
		
		console.log( JSON.stringify({ mob: userMobile, bizid: bizID }) );
		
		return fetch(serverURL + apiRegisterBiz, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ mob: userMobile, bizid: bizID })
			})
			.then(response => response.json())
			.then(data => {
				return null;
			})
			.catch(error => {
				console.error('Error:', error);
				return null;
			});
	}
	else {
		
		console.log(`CANNOT registerBusinessUser ${userMobile}/${bizID}`);
	}
}

function setCookie(cvalue, exdays) {
	
	console.log("set cookie");
	var d = new Date();
	d.setTime(d.getTime() + (exdays*24*60*60*1000));
	var expires = "expires="+ d.toUTCString();

	document.cookie = DEVICE_COOKIE + "=" + cvalue + "; " + expires + "; path=/; SameSite=Lax";
}

