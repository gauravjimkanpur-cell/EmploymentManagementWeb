let _token = null;
let _username = null;
let _role = null;

const Auth = {
    setSession: function(token, username, role) {
        _token = token;
        _username = username;
        _role = role;
    },
    clearSession: function() {
        _token = null;
        _username = null;
        _role = null;
    },
    getToken: function() {
        return _token;
    },
    getUsername: function() {
        return _username;
    },
    getRole: function() {
        return _role;
    },
    isAuthenticated: function() {
        return _token !== null;
    }
};
