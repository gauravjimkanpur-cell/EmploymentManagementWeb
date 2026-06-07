const API_BASE_URL = 'https://localhost:44326';

$.ajaxSetup({
    xhrFields: {
        withCredentials: true
    }
});

const originalAjax = $.ajax;
$.ajax = function(options) {
    if (Auth.getToken()) {
        options.headers = options.headers || {};
        options.headers['Authorization'] = 'Bearer ' + Auth.getToken();
    }
    return originalAjax(options).catch(function(error) {
        if (error.status === 401 && !options._retry && !options.url.includes('/api/auth/refresh') && !options.url.includes('/api/auth/login')) {
            options._retry = true;
            
            return originalAjax({
                url: API_BASE_URL + '/api/auth/refresh',
                method: 'POST',
                xhrFields: {
                    withCredentials: true
                }
            }).then(function(res) {
                Auth.setSession(res.token, res.username, res.role);
                options.headers = options.headers || {};
                options.headers['Authorization'] = 'Bearer ' + Auth.getToken();
                return originalAjax(options);
            }).catch(function(refreshError) {
                Auth.clearSession();
                window.location.href = '/Home/Login';
                return Promise.reject(refreshError);
            });
        }
        return Promise.reject(error);
    });
};

$(document).ready(function() {
    const path = window.location.pathname.toLowerCase();
    
    $.ajax({
        url: API_BASE_URL + '/api/auth/refresh',
        method: 'POST',
        xhrFields: {
            withCredentials: true
        }
    }).then(function(res) {
        Auth.setSession(res.token, res.username, res.role);
        if (path.includes('/home/login')) {
            window.location.href = '/';
        } else {
            setupMainApp();
        }
    }).catch(function() {
        Auth.clearSession();
        if (!path.includes('/home/login')) {
            window.location.href = '/Home/Login';
        } else {
            setupLoginForm();
        }
    });
});

function setupLoginForm() {
    $('#loginBtn').on('click', function(e) {
        if (!$('#loginForm')[0].reportValidity()) {
            return;
        }
        e.preventDefault();
        
        const username = $('#usernameInput').val().trim();
        const password = $('#passwordInput').val();
        
        $('#loginBtnText').addClass('d-none');
        $('#loginBtnSpinner').removeClass('d-none');
        $('#loginBtn').prop('disabled', true);
        $('#login-error-alert').addClass('d-none');
        
        $.ajax({
            url: API_BASE_URL + '/api/auth/login',
            method: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ username, password }),
            success: function(res) {
                window.location.href = '/';
            },
            error: function(xhr) {
                let msg = 'Invalid username or password.';
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                }
                $('#login-error-msg').text(msg);
                $('#login-error-alert').removeClass('d-none');
                
                $('#loginBtnText').removeClass('d-none');
                $('#loginBtnSpinner').addClass('d-none');
                $('#loginBtn').prop('disabled', false);
            }
        });
    });
}

function setupMainApp() {
    $('#appHeader').show();
    $('#navUsername').text(Auth.getUsername());
    $('#navRole').text(Auth.getRole());
    
    if (Auth.getRole() === 'Admin') {
        $('#addEmployeeBtn').removeClass('d-none');
    }
    
    $('#navLogoutBtn').on('click', handleLogout);
    
    $('#navChangePasswordBtn').on('click', function() {
        $('#changePasswordForm')[0].reset();
        $('#change-pwd-error-alert').addClass('d-none');
        const modal = new bootstrap.Modal(document.getElementById('changePasswordModal'));
        modal.show();
    });

    $('#saveChangePasswordBtn').on('click', function() {
        if (!$('#changePasswordForm')[0].reportValidity()) {
            return;
        }
        handleChangePassword();
    });
    
    $('#menu-dashboard').on('click', function(e) {
        e.preventDefault();
        showSection('dashboard');
    });
    
    $('#menu-employees').on('click', function(e) {
        e.preventDefault();
        showSection('employees');
    });
    
    $('#filterSearch, #filterDepartment, #filterStatus').on('change input', function() {
        loadEmployees();
    });
    
    $('#clearFiltersBtn').on('click', function() {
        $('#filterSearch').val('');
        $('#filterDepartment').val('');
        $('#filterStatus').val('');
        loadEmployees();
    });
    
    $('#saveEmployeeBtn').on('click', function(e) {
        if (!$('#employeeForm')[0].reportValidity()) {
            return;
        }
        handleSaveEmployee(e);
    });
    
    showSection('dashboard');
}

function showSection(section) {
    $('.nav-link').removeClass('active');
    
    if (section === 'dashboard') {
        $('#menu-dashboard').addClass('active');
        $('#dashboard-section').show();
        $('#employees-section').hide();
        loadDashboardStats();
    } else {
        $('#menu-employees').addClass('active');
        $('#dashboard-section').hide();
        $('#employees-section').show();
        loadEmployees();
    }
}

function handleLogout() {
    $.ajax({
        url: API_BASE_URL + '/api/auth/logout',
        method: 'POST',
        success: function() {
            Auth.clearSession();
            window.location.href = '/Home/Login';
        },
        error: function() {
            Auth.clearSession();
            window.location.href = '/Home/Login';
        }
    });
}

function handleChangePassword() {
    const oldPassword = $('#oldPassword').val();
    const newPassword = $('#newPassword').val();
    const confirmPassword = $('#confirmPassword').val();

    if (newPassword !== confirmPassword) {
        $('#change-pwd-error-msg').text('New password and confirmation do not match.');
        $('#change-pwd-error-alert').removeClass('d-none');
        return;
    }

    $('#saveChangePasswordBtn').prop('disabled', true).text('Saving...');

    $.ajax({
        url: API_BASE_URL + '/api/auth/change-password',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ oldPassword, newPassword, confirmPassword }),
        success: function() {
            const modal = bootstrap.Modal.getInstance(document.getElementById('changePasswordModal'));
            if (modal) modal.hide();
            showToast('Password changed successfully.');
            $('#saveChangePasswordBtn').prop('disabled', false).text('Change Password');
        },
        error: function(xhr) {
            let msg = 'Failed to change password.';
            if (xhr.responseJSON && xhr.responseJSON.message) {
                msg = xhr.responseJSON.message;
            }
            $('#change-pwd-error-msg').text(msg);
            $('#change-pwd-error-alert').removeClass('d-none');
            $('#saveChangePasswordBtn').prop('disabled', false).text('Change Password');
        }
    });
}

function loadDashboardStats() {
    $.ajax({
        url: API_BASE_URL + '/api/dashboard/stats',
        method: 'GET',
        success: function(res) {
            $('#stat-total').text(res.totalEmployees);
            $('#stat-active').text(res.activeEmployees);
            $('#stat-inactive').text(res.inactiveEmployees);
        }
    });
}

function loadEmployees() {
    const search = $('#filterSearch').val().trim();
    const department = $('#filterDepartment').val();
    const isActive = $('#filterStatus').val();
    
    let url = API_BASE_URL + '/api/employees?';
    if (search) url += 'search=' + encodeURIComponent(search) + '&';
    if (department) url += 'department=' + encodeURIComponent(department) + '&';
    if (isActive) url += 'isActive=' + isActive + '&';
    
    $.ajax({
        url: url,
        method: 'GET',
        success: function(employees) {
            renderEmployeeTable(employees);
        }
    });
}

function renderEmployeeTable(employees) {
    const tbody = $('#employeeTableBody');
    tbody.empty();
    
    const isAdmin = Auth.getRole() === 'Admin';

    if (!isAdmin) {
        $('th:last-child').text('');
    } else {
        $('th:last-child').text('ACTIONS').addClass('text-end');
    }
    
    if (employees.length === 0) {
        tbody.append('<tr><td colspan="7" class="text-center py-4 text-muted">No employees found.</td></tr>');
        return;
    }
    
    employees.forEach(function(emp) {
        const name = emp.firstName + ' ' + emp.lastName;
        const statusBadge = emp.isActive 
            ? '<span class="badge bg-success">Active</span>' 
            : '<span class="badge bg-danger">Inactive</span>';
            
        let actionButtons = '';
        if (isAdmin) {
            actionButtons = `
                <button class="btn btn-outline-primary btn-sm me-1" onclick="openEditModal(${emp.employeeId})" title="Edit">
                    <i class="fa-solid fa-pencil"></i>
                </button>
                <button class="btn btn-outline-danger btn-sm" onclick="deleteEmployee(${emp.employeeId})" title="Delete">
                    <i class="fa-solid fa-trash"></i>
                </button>
            `;
        }
        
        const row = `
            <tr>
                <td><code>${emp.employeeCode}</code></td>
                <td>${name}</td>
                <td>${emp.email}</td>
                <td>${emp.department}</td>
                <td>${emp.designation}</td>
                <td>${statusBadge}</td>
                <td class="text-end">${actionButtons}</td>
            </tr>
        `;
        tbody.append(row);
    });
}

function showToast(message) {
    $('#toastMessage').text(message);
    const toastEl = document.getElementById('successToast');
    const toast = new bootstrap.Toast(toastEl);
    toast.show();
}

$('#addEmployeeBtn').on('click', function() {
    $('#employeeForm')[0].reset();
    $('#formEmployeeId').val('');
    $('#empCode').prop('disabled', false);
    $('#empPassword').prop('required', true);
    $('#pwdRequiredStar').show();
    $('#employeeModalLabel').text('Add Employee');
    $('#form-error-alert').addClass('d-none');
    
    const modal = new bootstrap.Modal(document.getElementById('employeeModal'));
    modal.show();
});

function openEditModal(id) {
    $.ajax({
        url: API_BASE_URL + '/api/employees/' + id,
        method: 'GET',
        success: function(emp) {
            $('#formEmployeeId').val(emp.employeeId);
            $('#empCode').val(emp.employeeCode).prop('disabled', true);
            $('#empFirstName').val(emp.firstName);
            $('#empLastName').val(emp.lastName);
            $('#empEmail').val(emp.email);
            $('#empJoiningDate').val(emp.joiningDate.split('T')[0]);
            $('#empDepartment').val(emp.department);
            $('#empDesignation').val(emp.designation);
            $('#empIsActive').prop('checked', emp.isActive);
            $('#empRole').val(emp.role || 'User');
            $('#empPassword').val('').prop('required', false);
            $('#pwdRequiredStar').hide();
            
            $('#employeeModalLabel').text('Edit Employee');
            $('#form-error-alert').addClass('d-none');
            
            const modal = new bootstrap.Modal(document.getElementById('employeeModal'));
            modal.show();
        }
    });
}

function handleSaveEmployee(e) {
    e.preventDefault();
    
    const id = $('#formEmployeeId').val();
    const data = {
        employeeCode: $('#empCode').val().trim(),
        firstName: $('#empFirstName').val().trim(),
        lastName: $('#empLastName').val().trim(),
        email: $('#empEmail').val().trim(),
        joiningDate: $('#empJoiningDate').val(),
        department: $('#empDepartment').val(),
        designation: $('#empDesignation').val().trim(),
        isActive: $('#empIsActive').is(':checked'),
        role: $('#empRole').val(),
        password: $('#empPassword').val() || null
    };
    
    const isEdit = id !== '';
    const url = isEdit ? (API_BASE_URL + '/api/employees/' + id) : (API_BASE_URL + '/api/employees');
    const method = isEdit ? 'PUT' : 'POST';
    
    $.ajax({
        url: url,
        method: method,
        contentType: 'application/json',
        data: JSON.stringify(data),
        success: function() {
            const modal = bootstrap.Modal.getInstance(document.getElementById('employeeModal'));
            if (modal) modal.hide();
            
            showToast(isEdit ? 'Employee updated successfully.' : 'Employee added successfully.');
            loadEmployees();
        },
        error: function(xhr) {
            let msg = 'Failed to save employee.';
            if (xhr.responseJSON && xhr.responseJSON.message) {
                msg = xhr.responseJSON.message;
            } else if (xhr.responseJSON && xhr.responseJSON.errors) {
                msg = Object.values(xhr.responseJSON.errors).flat().join('<br>');
            }
            $('#form-error-msg').html(msg);
            $('#form-error-alert').removeClass('d-none');
        }
    });
}

function deleteEmployee(id) {
    if (confirm('Are you sure you want to delete this employee?')) {
        $.ajax({
            url: API_BASE_URL + '/api/employees/' + id,
            method: 'DELETE',
            success: function() {
                showToast('Employee deleted successfully.');
                loadEmployees();
            },
            error: function(xhr) {
                let msg = 'Failed to delete employee.';
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                }
                alert(msg);
            }
        });
    }
}

function formatDateTime(isoString) {
    const date = new Date(isoString);
    return date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0') + ' ' +
        String(date.getHours()).padStart(2, '0') + ':' +
        String(date.getMinutes()).padStart(2, '0');
}

window.openEditModal = openEditModal;
window.deleteEmployee = deleteEmployee;

